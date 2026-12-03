from __future__ import annotations

from datetime import UTC, datetime, timedelta
from functools import lru_cache

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import Settings, get_settings
from ..models.user import User
from ..schemas.errors import InvalidCredentials
from .passwords import hash_password, verify_password


@lru_cache(maxsize=1)
def _dummy_hash() -> str:
    # Verifying against a dummy hash keeps unknown-username attempts close in cost
    # to wrong-password attempts, which avoids a simple timing oracle.
    return hash_password("not-a-real-account-password")


def authenticate_user(
    db: Session, username: str, password: str, settings: Settings | None = None
) -> User:
    settings = settings or get_settings()
    cleaned = (username or "").strip().lower()

    user = db.execute(
        select(User).where(func.lower(User.username) == cleaned)
    ).scalar_one_or_none()

    if user is None:
        verify_password(_dummy_hash(), password)
        raise InvalidCredentials("Invalid username or password")

    now = datetime.now(UTC)
    if user.locked_until is not None:
        if user.locked_until > now:
            verify_password(user.password_hash, password)
            raise InvalidCredentials("Invalid username or password")
        user.locked_until = None
        user.failed_login_count = 0

    if not user.is_active:
        verify_password(user.password_hash, password)
        raise InvalidCredentials("Invalid username or password")

    if not verify_password(user.password_hash, password):
        user.failed_login_count += 1
        if user.failed_login_count >= settings.lockout_threshold:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
        db.commit()
        raise InvalidCredentials("Invalid username or password")

    user.failed_login_count = 0
    user.locked_until = None
    db.commit()
    return user
