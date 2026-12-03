from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models.app_settings import (
    DEFAULT_ALLOWED_EXTENSIONS,
    DEFAULT_APP_NAME,
    DEFAULT_APP_SHORT_NAME,
    AppSettings,
)
from ..models.user import User
from ..schemas.app_settings import SettingsAdmin, SettingsPublic, SettingsUpdate
from ..schemas.errors import ValidationFailure
from . import audit
from .file_types import BASE_EXTENSIONS, MAX_FILE_SIZE, FilePolicy, default_policy

MIN_MAX_MB = 1
MAX_MAX_MB = 30
MAX_APP_NAME = 60
MAX_SHORT_NAME = 15


def _failure(code: str, field: str, message: str) -> ValidationFailure:
    return ValidationFailure(
        message,
        [{"code": code, "field": field, "message": message}],
    )


def _clean_name(value: Any, field: str, maximum: int, required_code: str, long_code: str) -> str:
    cleaned = str(value or "").strip()
    if not cleaned:
        raise _failure(required_code, field, "الاسم مطلوب.")
    if len(cleaned) > maximum:
        raise _failure(long_code, field, f"الحد الأقصى {maximum} حرفاً.")
    if any(ord(character) < 32 for character in cleaned):
        code = "app_name_control_char" if field == "app_name" else "app_short_control_char"
        raise _failure(code, field, "الاسم يحتوي محرفاً غير صالح.")
    return cleaned


def _clean_extensions(values: list[str]) -> list[str]:
    requested: set[str] = set()
    for raw in values or []:
        value = str(raw or "").strip().lower()
        if not value:
            continue
        if not value.startswith("."):
            value = f".{value}"
        if value not in BASE_EXTENSIONS:
            raise _failure("unknown_extension", "allowed_extensions", "نوع ملف غير معروف.")
        requested.add(value)
    if not requested:
        raise _failure("no_extensions", "allowed_extensions", "يجب تفعيل نوع واحد على الأقل.")
    return [extension for extension in BASE_EXTENSIONS if extension in requested]


def _clean_max_mb(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise _failure("invalid_max_file_size", "max_file_size_mb", "أدخل عدداً صحيحاً من 1 إلى 30.")
    if value < MIN_MAX_MB or value > MAX_MAX_MB:
        code = "max_file_size_above_ceiling" if value > MAX_MAX_MB else "invalid_max_file_size"
        raise _failure(code, "max_file_size_mb", "الحد الأقصى يجب أن يكون بين 1 و30 م.ب.")
    return value


def get_or_create_default(db: Session) -> AppSettings:
    settings = db.get(AppSettings, 1)
    if settings is not None:
        return settings
    settings = AppSettings(
        id=1,
        app_name=DEFAULT_APP_NAME,
        app_short_name=DEFAULT_APP_SHORT_NAME,
        allowed_extensions=list(DEFAULT_ALLOWED_EXTENSIONS),
        max_file_size_bytes=MAX_FILE_SIZE,
        version=1,
    )
    db.add(settings)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        settings = db.get(AppSettings, 1)
        if settings is None:
            raise
        return settings
    db.refresh(settings)
    return settings


def policy_for(settings: AppSettings) -> FilePolicy:
    return FilePolicy(
        allowed_extensions=frozenset(settings.allowed_extensions),
        max_file_size_bytes=settings.max_file_size_bytes,
    )


def get_policy(db: Session) -> FilePolicy:
    settings = db.get(AppSettings, 1)
    if settings is None:
        return default_policy()
    return policy_for(settings)


def public_payload(settings: AppSettings) -> SettingsPublic:
    return SettingsPublic(
        app_name=settings.app_name,
        app_short_name=settings.app_short_name,
        allowed_extensions=list(settings.allowed_extensions),
        max_file_size_mb=settings.max_file_size_bytes // 1_048_576,
        max_file_size_bytes=settings.max_file_size_bytes,
        version=settings.version,
        updated_at=settings.updated_at,
    )


def admin_payload(db: Session, settings: AppSettings) -> SettingsAdmin:
    updated_by_name = None
    if settings.updated_by is not None:
        updater = db.get(User, settings.updated_by)
        if updater is not None:
            updated_by_name = updater.full_name or updater.username
    return SettingsAdmin(
        **public_payload(settings).model_dump(),
        updated_by=settings.updated_by,
        updated_by_name=updated_by_name,
    )


def update_settings(
    db: Session,
    *,
    actor: User,
    payload: SettingsUpdate,
    source: audit.AuditSource | None = None,
) -> AppSettings:
    settings = get_or_create_default(db)
    app_name = _clean_name(
        payload.app_name,
        "app_name",
        MAX_APP_NAME,
        "app_name_required",
        "app_name_too_long",
    )
    app_short_name = _clean_name(
        payload.app_short_name,
        "app_short_name",
        MAX_SHORT_NAME,
        "app_short_name_required",
        "app_short_name_too_long",
    )
    extensions = _clean_extensions(payload.allowed_extensions)
    max_mb = _clean_max_mb(payload.max_file_size_mb)
    max_bytes = max_mb * 1_048_576

    changed: list[str] = []
    if settings.app_name != app_name:
        changed.append("app_name")
    if settings.app_short_name != app_short_name:
        changed.append("app_short_name")
    if list(settings.allowed_extensions) != extensions:
        changed.append("allowed_extensions")
    if settings.max_file_size_bytes != max_bytes:
        changed.append("max_file_size_mb")

    if not changed:
        return settings

    settings.app_name = app_name
    settings.app_short_name = app_short_name
    settings.allowed_extensions = extensions
    settings.max_file_size_bytes = max_bytes
    settings.version += 1
    settings.updated_by = actor.id
    settings.updated_at = datetime.now(UTC)

    audit.record(
        db,
        actor=actor,
        action="settings.updated",
        entity_type="settings",
        entity_id="1",
        metadata={
            "changed_fields": changed,
            "app_name": app_name,
            "app_short_name": app_short_name,
            "allowed_extensions": extensions,
            "max_file_size_mb": max_mb,
        },
        source=source,
    )
    db.commit()
    db.refresh(settings)
    return settings

