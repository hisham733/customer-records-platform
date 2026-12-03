from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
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

    session.last_seen_at = now
    db.commit()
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
