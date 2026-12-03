from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models.backup_settings import BackupSettings
from ..models.user import User
from ..schemas.backup import BackupSettingsAdmin, BackupSettingsPublic, BackupSettingsUpdate
from ..schemas.errors import ValidationFailure
from . import audit

SCHEDULE_PATTERN = re.compile(r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
MIN_RETENTION = 1
MAX_RETENTION = 365


def _failure(code: str, field: str, message: str) -> ValidationFailure:
    return ValidationFailure(
        message,
        [{"code": code, "field": field, "message": message}],
    )


def _clean_schedule(value: Any) -> str:
    cleaned = str(value or "").strip()
    if not SCHEDULE_PATTERN.fullmatch(cleaned):
        raise _failure(
            "invalid_schedule_time",
            "schedule_time",
            "أدخل وقتاً بصيغة HH:MM من 00:00 إلى 23:59.",
        )
    return cleaned


def _clean_retention(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise _failure("invalid_retention_sets", "retention_sets", "أدخل عدداً صحيحاً من 1 إلى 365.")
    if value < MIN_RETENTION or value > MAX_RETENTION:
        raise _failure(
            "invalid_retention_sets",
            "retention_sets",
            "عدد النسخ يجب أن يكون بين 1 و365.",
        )
    return value


def get_or_create_default(db: Session) -> BackupSettings:
    settings = db.get(BackupSettings, 1)
    if settings is not None:
        return settings
    config = get_settings()
    settings = BackupSettings(
        id=1,
        enabled=config.backup_enabled,
        schedule_time=config.backup_time,
        retention_sets=config.backup_retention_sets,
        version=1,
    )
    db.add(settings)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        settings = db.get(BackupSettings, 1)
        if settings is None:
            raise
        return settings
    db.refresh(settings)
    return settings


def public_payload(settings: BackupSettings) -> BackupSettingsPublic:
    return BackupSettingsPublic(
        enabled=settings.enabled,
        schedule_time=settings.schedule_time,
        retention_sets=settings.retention_sets,
        version=settings.version,
        updated_at=settings.updated_at,
    )


def admin_payload(db: Session, settings: BackupSettings) -> BackupSettingsAdmin:
    updated_by_name = None
    if settings.updated_by is not None:
        updater = db.get(User, settings.updated_by)
        if updater is not None:
            updated_by_name = updater.full_name or updater.username
    return BackupSettingsAdmin(
        **public_payload(settings).model_dump(),
        updated_by=settings.updated_by,
        updated_by_name=updated_by_name,
    )


def update_settings(
    db: Session,
    *,
    actor: User,
    payload: BackupSettingsUpdate,
    source: audit.AuditSource | None = None,
) -> BackupSettings:
    settings = get_or_create_default(db)
    schedule_time = _clean_schedule(payload.schedule_time)
    retention_sets = _clean_retention(payload.retention_sets)
    enabled = bool(payload.enabled)

    changed: list[str] = []
    if settings.enabled != enabled:
        changed.append("enabled")
    if settings.schedule_time != schedule_time:
        changed.append("schedule_time")
    if settings.retention_sets != retention_sets:
        changed.append("retention_sets")

    if not changed:
        return settings

    settings.enabled = enabled
    settings.schedule_time = schedule_time
    settings.retention_sets = retention_sets
    settings.version += 1
    settings.updated_by = actor.id
    settings.updated_at = datetime.now(UTC)

    audit.record(
        db,
        actor=actor,
        action="backup.settings_updated",
        entity_type="backup_settings",
        entity_id="1",
        metadata={
            "changed_fields": changed,
            "enabled": enabled,
            "schedule_time": schedule_time,
            "retention_sets": retention_sets,
        },
        source=source,
    )
    db.commit()
    db.refresh(settings)
    return settings


def config_payload(settings: BackupSettings) -> dict[str, Any]:
    return {
        "enabled": settings.enabled,
        "schedule_time": settings.schedule_time,
        "retention_sets": settings.retention_sets,
        "version": settings.version,
    }
