from __future__ import annotations

import logging
import sys

from sqlalchemy import select

from ..config import Settings, get_settings
from ..database import get_session_factory
from ..models.user import User
from ..services.usernames import InvalidUsername, validate_username
from .passwords import hash_password, validate_password_length

logger = logging.getLogger("records.bootstrap")


class BootstrapError(RuntimeError):
    pass


def ensure_initial_admin(settings: Settings | None = None) -> bool:
    settings = settings or get_settings()
    session_factory = get_session_factory()
    with session_factory() as db:
        existing = db.execute(
            select(User.id)
            .where(User.role == "admin", User.is_active.is_(True))
            .limit(1)
        ).first()
        if existing is not None:
            return False

        username = (settings.initial_admin_username or "").strip()
        password = settings.initial_admin_password or ""
        if not username or not password:
            raise BootstrapError(
                "No active administrator exists. Set INITIAL_ADMIN_USERNAME and "
                "INITIAL_ADMIN_PASSWORD, then start the stack again."
            )
        try:
            username = validate_username(username)
            validate_password_length(password, settings.password_min_length)
        except (InvalidUsername, ValueError) as exc:
            raise BootstrapError(f"Invalid bootstrap administrator: {exc}") from exc

        user = User(
            username=username,
            full_name=settings.initial_admin_full_name or "Administrator",
            password_hash=hash_password(password),
            role="admin",
            permissions=[],
            is_active=True,
            must_change_password=True,
            password_changed_at=None,
        )
        db.add(user)
        db.commit()
        logger.info("bootstrap administrator created", extra={"event": "bootstrap_admin"})
        return True


def main() -> int:
    settings = get_settings()
    logging.basicConfig(level=settings.log_level.upper())
    try:
        created = ensure_initial_admin(settings)
    except BootstrapError as exc:
        print(f"BOOTSTRAP FAILED: {exc}", file=sys.stderr)
        return 1
    if created:
        print("BOOTSTRAP OK: initial administrator created (password change required)")
    else:
        print("BOOTSTRAP OK: an active administrator already exists")
    return 0


if __name__ == "__main__":
    sys.exit(main())
