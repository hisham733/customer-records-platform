from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, exists, select, update
from sqlalchemy.orm import Session

from ..config import Settings, get_settings
from ..models.session import UserSession
from ..models.user import User


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def is_session_valid(
    *, expires_at: datetime, last_seen_at: datetime, now: datetime, idle_minutes: int
) -> bool:
    if expires_at <= now:
        return False
    return last_seen_at + timedelta(minutes=idle_minutes) > now


def session_touch_interval(idle_minutes: int) -> timedelta:
    """Keep timestamp lag bounded to 10% of idle time, capped at one minute."""
    return timedelta(seconds=min(60.0, idle_minutes * 6.0))


def create_session(
    db: Session, user: User, settings: Settings | None = None
) -> tuple[str, UserSession]:
    settings = settings or get_settings()
    raw_token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    session = UserSession(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        created_at=now,
        last_seen_at=now,
        expires_at=now + timedelta(hours=settings.session_max_hours),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return raw_token, session


def validate_session(
    db: Session, raw_token: str | None, settings: Settings | None = None
) -> tuple[UserSession, User] | None:
    if not raw_token:
        return None
    settings = settings or get_settings()

    session = db.execute(
        select(UserSession).where(UserSession.token_hash == hash_token(raw_token))
    ).scalar_one_or_none()
    if session is None:
        return None

    user = db.get(User, session.user_id)
    if user is None or not user.is_active:
        return None

    now = datetime.now(UTC)
    if not is_session_valid(
        expires_at=session.expires_at,
        last_seen_at=session.last_seen_at,
        now=now,
        idle_minutes=settings.session_idle_minutes,
    ):
        db.delete(session)
        db.commit()
        return None

    cutoff = now - session_touch_interval(settings.session_idle_minutes)
    if session.last_seen_at <= cutoff:
        result = db.execute(
            update(UserSession)
            .where(
                UserSession.id == session.id,
                UserSession.last_seen_at <= cutoff,
                UserSession.expires_at > now,
                exists(
                    select(User.id).where(
                        User.id == UserSession.user_id,
                        User.is_active.is_(True),
                    )
                ),
            )
            .values(last_seen_at=now)
            .execution_options(synchronize_session=False)
        )
        if int(result.rowcount or 0) == 1:
            db.commit()
            return session, user

        # A concurrent refresh, deletion, expiry, or deactivation can make the
        # conditional update affect zero rows. Re-read instead of trusting the
        # identity-map copy loaded before the update.
        fresh = db.execute(
            select(UserSession)
            .where(UserSession.id == session.id)
            .execution_options(populate_existing=True)
        ).scalar_one_or_none()
        if fresh is None:
            return None

        current_now = datetime.now(UTC)
        if not is_session_valid(
            expires_at=fresh.expires_at,
            last_seen_at=fresh.last_seen_at,
            now=current_now,
            idle_minutes=settings.session_idle_minutes,
        ):
            db.delete(fresh)
            db.commit()
            return None

        if not db.scalar(
            select(User.id).where(
                User.id == fresh.user_id,
                User.is_active.is_(True),
            )
        ):
            return None

        return fresh, user
    return session, user


def revoke_session(db: Session, raw_token: str | None) -> None:
    if not raw_token:
        return
    db.execute(delete(UserSession).where(UserSession.token_hash == hash_token(raw_token)))
    db.commit()


def revoke_user_sessions(
    db: Session, user_id: uuid.UUID, keep_session_id: uuid.UUID | None = None
) -> int:
    statement = delete(UserSession).where(UserSession.user_id == user_id)
    if keep_session_id is not None:
        statement = statement.where(UserSession.id != keep_session_id)
    result = db.execute(statement)
    db.commit()
    return int(result.rowcount or 0)
