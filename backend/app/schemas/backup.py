from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class BackupSettingsPublic(BaseModel):
    enabled: bool
    schedule_time: str
    retention_sets: int
    version: int
    updated_at: datetime


class BackupSettingsAdmin(BackupSettingsPublic):
    updated_by: uuid.UUID | None
    updated_by_name: str | None


class BackupSettingsUpdate(BaseModel):
    enabled: bool
    schedule_time: str
    retention_sets: int


class BackupChecks(BaseModel):
    database_dump_ok: bool
    attachments_ok: bool
    legacy_import_ok: bool
    manifest_ok: bool


class BackupLastSuccess(BaseModel):
    set_name: str
    finished_at: datetime
    age_hours: float
    app_version: str | None
    db_revision: str | None
    customers: int
    attachments: int
    legacy_files: int
    duration_seconds: int
    verified: bool


class BackupLastAttempt(BaseModel):
    set_name: str | None
    status: str
    finished_at: datetime | None
    error: str | None
    checks: BackupChecks | None


class BackupScheduler(BaseModel):
    checked_at: datetime | None
    age_minutes: float | None
    state: str | None
    next_due_at: datetime | None
    reason: str | None
    error: str | None
    policy_version: int | None
    stale: bool


class BackupWarning(BaseModel):
    code: str
    message: str


class BackupStatus(BaseModel):
    state: str
    enabled: bool
    schedule_time: str
    retention_sets: int
    backup_root: str
    read_only: bool
    next_due_at: datetime | None
    last_success: BackupLastSuccess | None
    last_attempt: BackupLastAttempt | None
    scheduler: BackupScheduler | None
    warnings: list[BackupWarning]


class BackupSetPublic(BaseModel):
    set_name: str
    status: str
    label: str | None
    finished_at: str | None
    app_version: str | None
    db_revision: str | None
    customers: int
    attachments: int
    legacy_files: int
    size_bytes: int


class BackupSetsPage(BaseModel):
    sets: list[BackupSetPublic]


class BackupRestoreRequest(BaseModel):
    set_name: str
    confirmation: str


class BackupRestoreState(BaseModel):
    status: str
    set_name: str | None
    safety_set: str | None
    step: str | None
    message: str | None
    actor: str | None
    started_at: str | None
    finished_at: str | None
