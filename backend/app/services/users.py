from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth.passwords import hash_password, validate_password_length
from ..auth.sessions import revoke_user_sessions
from ..config import Settings, get_settings
from ..models.user import User
from ..schemas.errors import (
    LastAdmin,
    NotFound,
    UsernameTaken,
    ValidationFailure,
)
from ..schemas.users import UserCreate, UserUpdate
from ..services.permissions import (
    UnknownPermission,
    UnknownRole,
    normalize_permissions,
    validate_role,
)
from ..services.usernames import InvalidUsername, validate_username
from . import audit


def _validation(message: str) -> ValidationFailure:
    return ValidationFailure(message, [{"msg": message}])


def _lock_active_admin_ids(db: Session) -> list[uuid.UUID]:
    rows = db.execute(
        select(User.id)
        .where(User.role == "admin", User.is_active.is_(True))
        .order_by(User.id)
        .with_for_update()
    ).scalars()
    return list(rows)


def _ensure_username_free(db: Session, username: str, exclude_id: uuid.UUID | None = None) -> None:
    statement = select(User.id).where(func.lower(User.username) == username.lower())
    if exclude_id is not None:
        statement = statement.where(User.id != exclude_id)
    if db.execute(statement.limit(1)).first() is not None:
        raise UsernameTaken("That username is already in use", {"username": username})


def get_user(db: Session, user_id: uuid.UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise NotFound("User not found")
    return user


def list_users(
    db: Session,
    *,
    q: str | None = None,
    role: str | None = None,
    is_active: bool | None = None,
) -> list[User]:
    statement = select(User)
    if q:
        pattern = f"%{q.strip().lower()}%"
        statement = statement.where(
            func.lower(User.username).like(pattern) | func.lower(User.full_name).like(pattern)
        )
    if role is not None:
        if role not in ("admin", "user"):
            raise _validation("role must be 'admin' or 'user'")
        statement = statement.where(User.role == role)
    if is_active is not None:
        statement = statement.where(User.is_active.is_(is_active))
    statement = statement.order_by(func.lower(User.username))
    return list(db.execute(statement).scalars())


def create_user(
    db: Session,
    payload: UserCreate,
    actor: User,
    settings: Settings | None = None,
    audit_source: audit.AuditSource | None = None,
) -> User:
    settings = settings or get_settings()
    try:
        username = validate_username(payload.username)
        role = validate_role(payload.role)
    except (InvalidUsername, UnknownRole) as exc:
        raise _validation(str(exc)) from exc

    full_name = (payload.full_name or "").strip()
    if not full_name:
        raise _validation("full_name must not be blank")

    try:
        validate_password_length(payload.password, settings.password_min_length)
    except ValueError as exc:
        raise _validation(str(exc)) from exc

    if role == "admin" and payload.permissions:
        raise _validation("administrators hold every permission; permissions must be empty")

    try:
        permissions = normalize_permissions(payload.permissions) if role == "user" else []
    except UnknownPermission as exc:
        raise _validation(str(exc)) from exc

    _ensure_username_free(db, username)

    user = User(
        username=username,
        full_name=full_name,
        password_hash=hash_password(payload.password),
        role=role,
        permissions=permissions,
        is_active=True,
        must_change_password=True,
        failed_login_count=0,
        locked_until=None,
        password_changed_at=None,
        created_by=actor.id,
        updated_by=actor.id,
    )
    db.add(user)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="user.created",
        entity_type="user",
        entity_id=str(user.id),
        metadata={"username": user.username, "role": user.role},
        source=audit_source,
    )
    db.commit()
    db.refresh(user)
    return user


def update_user(
    db: Session,
    target: User,
    payload: UserUpdate,
    actor: User,
    settings: Settings | None = None,
    audit_source: audit.AuditSource | None = None,
) -> User:
    supplied = payload.model_dump(exclude_unset=True)
    changed: list[str] = []

    new_role = target.role
    if "role" in supplied and supplied["role"] is not None:
        try:
            new_role = validate_role(supplied["role"])
        except UnknownRole as exc:
            raise _validation(str(exc)) from exc

    new_active = target.is_active
    if "is_active" in supplied and supplied["is_active"] is not None:
        new_active = bool(supplied["is_active"])

    if target.role == "admin" and target.is_active and (new_role != "admin" or not new_active):
        other_admins = [
            admin_id for admin_id in _lock_active_admin_ids(db) if admin_id != target.id
        ]
        if not other_admins:
            raise LastAdmin("At least one active administrator must remain")

    if "full_name" in supplied and supplied["full_name"] is not None:
        full_name = supplied["full_name"].strip()
        if not full_name:
            raise _validation("full_name must not be blank")
        if target.full_name != full_name:
            changed.append("full_name")
        target.full_name = full_name

    if "permissions" in supplied:
        raw_permissions = supplied["permissions"] or []
        if new_role == "admin" and raw_permissions:
            raise _validation("administrators hold every permission; permissions must be empty")
        if new_role == "user":
            try:
                target.permissions = normalize_permissions(raw_permissions)
                changed.append("permissions")
            except UnknownPermission as exc:
                raise _validation(str(exc)) from exc
        else:
            target.permissions = []

    if new_role != target.role:
        changed.append("role")
        target.role = new_role
        if new_role == "admin":
            target.permissions = []
        elif "permissions" not in supplied:
            target.permissions = []

    if target.is_active != new_active:
        changed.append("is_active")
    target.is_active = new_active
    target.updated_by = actor.id
    target.updated_at = datetime.now(UTC)
    db.flush()
    if changed:
        audit.record(
            db,
            actor=actor,
            action="user.updated",
            entity_type="user",
            entity_id=str(target.id),
            metadata={"username": target.username, "changed_fields": changed},
            source=audit_source,
        )
    db.commit()
    db.refresh(target)

    if not target.is_active:
        revoke_user_sessions(db, target.id)
    return target


def delete_user(
    db: Session,
    target: User,
    actor: User,
    audit_source: audit.AuditSource | None = None,
) -> None:
    if target.role == "admin" and target.is_active:
        other_admins = [
            admin_id for admin_id in _lock_active_admin_ids(db) if admin_id != target.id
        ]
        if not other_admins:
            raise LastAdmin("At least one active administrator must remain")
    db.delete(target)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="user.deleted",
        entity_type="user",
        entity_id=str(target.id),
        metadata={"username": target.username, "role": target.role},
        source=audit_source,
    )
    db.commit()


def reset_password(
    db: Session,
    target: User,
    new_password: str,
    settings: Settings | None = None,
    *,
    actor: User | None = None,
    audit_source: audit.AuditSource | None = None,
) -> None:
    settings = settings or get_settings()
    try:
        validate_password_length(new_password, settings.password_min_length)
    except ValueError as exc:
        raise _validation(str(exc)) from exc

    target.password_hash = hash_password(new_password)
    target.must_change_password = True
    target.failed_login_count = 0
    target.locked_until = None
    target.password_changed_at = None
    db.flush()
    if actor is not None:
        audit.record(
            db,
            actor=actor,
            action="user.password_reset",
            entity_type="user",
            entity_id=str(target.id),
            metadata={"username": target.username},
            source=audit_source,
        )
    db.commit()
    revoke_user_sessions(db, target.id)
