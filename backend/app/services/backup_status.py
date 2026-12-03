from __future__ import annotations

import json
import re
from datetime import UTC, datetime, time, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from ..config import get_settings
from ..models.backup_settings import BackupSettings
from ..schemas.backup import (
    BackupChecks,
    BackupLastAttempt,
    BackupLastSuccess,
    BackupScheduler,
    BackupStatus,
    BackupWarning,
)
from . import backup_settings as backup_settings_service

SET_NAME_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}_\d{6}$")
STALE_HOURS = 26
HEARTBEAT_STALE_MINUTES = 30
STALE_LOCK_HOURS = 3


def _parse_datetime(value: Any) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed


def _age_hours(finished: datetime | None, now: datetime) -> float:
    if finished is None:
        return 0.0
    return max(0.0, (now - finished).total_seconds() / 3600)


def _age_minutes(checked: datetime | None, now: datetime) -> float | None:
    if checked is None:
        return None
    return max(0.0, (now - checked).total_seconds() / 60)


def _read_json(path: Path) -> tuple[dict[str, Any] | None, str | None]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None, "missing"
    except (OSError, ValueError, TypeError):
        return None, "unreadable"
    if not isinstance(data, dict):
        return None, "unreadable"
    return data, None


def _manifest(path: Path) -> dict[str, Any] | None:
    data, error = _read_json(path)
    return data if error is None else None


def _sets(root: Path) -> list[tuple[str, dict[str, Any]]]:
    if not root.is_dir():
        return []
    found: list[tuple[str, dict[str, Any]]] = []
    try:
        entries = list(root.iterdir())
    except OSError:
        return []
    for entry in entries:
        if not entry.is_dir() or not SET_NAME_PATTERN.fullmatch(entry.name):
            continue
        data = _manifest(entry / "manifest.json")
        if data is not None:
            found.append((entry.name, data))
    return found


def _settings_time(value: str) -> time | None:
    try:
        hour, minute = value.split(":", 1)
        return time(int(hour), int(minute))
    except (ValueError, TypeError):
        return None


def _next_due(
    *,
    enabled: bool,
    schedule_time: str,
    last_success: BackupLastSuccess | None,
    now: datetime,
    heartbeat_next: datetime | None,
) -> datetime | None:
    if not enabled:
        return None
    if heartbeat_next is not None:
        return heartbeat_next
    scheduled = _settings_time(schedule_time)
    if scheduled is None:
        return None
    today_scheduled = datetime.combine(now.date(), scheduled).astimezone()
    if last_success is None:
        return now
    finished = _parse_datetime(last_success.finished_at)
    if finished is None:
        return now
    if _age_hours(finished, now) > STALE_HOURS:
        return now
    if finished >= today_scheduled:
        return datetime.combine(now.date() + timedelta(days=1), scheduled).astimezone()
    if now < today_scheduled:
        return today_scheduled
    return now


def _checks(status: dict[str, Any] | None) -> BackupChecks | None:
    if status is None:
        return None
    return BackupChecks(
        database_dump_ok=bool(status.get("database_dump_ok")),
        attachments_ok=bool(status.get("attachments_ok")),
        legacy_import_ok=bool(status.get("legacy_import_ok")),
        manifest_ok=bool(status.get("manifest_ok")),
    )


def _success(set_name: str, manifest: dict[str, Any], now: datetime) -> BackupLastSuccess:
    finished = _parse_datetime(manifest.get("finished_at"))
    return BackupLastSuccess(
        set_name=set_name,
        finished_at=finished or now,
        age_hours=round(_age_hours(finished, now), 2),
        app_version=(
            manifest.get("app_version")
            if isinstance(manifest.get("app_version"), str)
            else None
        ),
        db_revision=(
            manifest.get("db_revision")
            if isinstance(manifest.get("db_revision"), str)
            else None
        ),
        customers=int((manifest.get("database") or {}).get("table_rows") or 0),
        attachments=int((manifest.get("attachments") or {}).get("file_count") or 0),
        legacy_files=int((manifest.get("legacy_import") or {}).get("file_count") or 0),
        duration_seconds=int(manifest.get("duration_seconds") or 0),
        verified=False,
    )


def _last_attempt_from_status(
    status: dict[str, Any],
    manifest_by_name: dict[str, dict[str, Any]],
    now: datetime,
) -> BackupLastAttempt | None:
    set_name = status.get("set_name")
    if not isinstance(set_name, str) or not set_name:
        set_name = None
    raw_status = status.get("status")
    status_map = {"ok": "success", "failed": "failed", "missing": "missing"}
    attempt_status = status_map.get(str(raw_status), str(raw_status or "missing"))
    finished = None
    error = status.get("error") if isinstance(status.get("error"), str) else None
    if set_name and set_name in manifest_by_name:
        finished = _parse_datetime(manifest_by_name[set_name].get("finished_at"))
        if error is None:
            manifest_error = manifest_by_name[set_name].get("error")
            error = manifest_error if isinstance(manifest_error, str) else None
    if finished is None:
        finished = _parse_datetime(status.get("checked_at"))
    return BackupLastAttempt(
        set_name=set_name,
        status=attempt_status,
        finished_at=finished or now,
        error=error,
        checks=_checks(status),
    )


def _last_attempt_from_manifests(
    sets: list[tuple[str, dict[str, Any]]], now: datetime
) -> BackupLastAttempt | None:
    failed = sorted(
        [(name, data) for name, data in sets if data.get("status") == "failed"],
        key=lambda item: item[0],
    )
    if not failed:
        return None
    name, data = failed[-1]
    finished = _parse_datetime(data.get("finished_at"))
    return BackupLastAttempt(
        set_name=name,
        status="failed",
        finished_at=finished or now,
        error=data.get("error") if isinstance(data.get("error"), str) else None,
        checks=None,
    )


def _scheduler(root: Path, now: datetime) -> tuple[BackupScheduler | None, list[BackupWarning]]:
    heartbeat, error = _read_json(root / "backup-scheduler.json")
    warnings: list[BackupWarning] = []
    if error == "missing":
        warnings.append(
            BackupWarning(
                code="scheduler_missing",
                message="لم يُسجّل المجدول أي فحص بعد. تأكد من تسجيل مهمة الفحص كل 15 دقيقة.",
            )
        )
        return None, warnings
    if error is not None or heartbeat is None:
        warnings.append(
            BackupWarning(
                code="scheduler_unreadable",
                message="تعذر قراءة آخر فحص للمجدول.",
            )
        )
        return None, warnings
    checked = _parse_datetime(heartbeat.get("checked_at"))
    age = _age_minutes(checked, now)
    stale = age is None or age > HEARTBEAT_STALE_MINUTES
    state = heartbeat.get("state") if isinstance(heartbeat.get("state"), str) else None
    if stale:
        warnings.append(
            BackupWarning(
                code="scheduler_stale",
                message="آخر فحص للمجدول أقدم من 30 دقيقة. تأكد من تشغيل مهمة الفحص.",
            )
        )
    if state == "error":
        warnings.append(
            BackupWarning(
                code="scheduler_error",
                message="آخر فحص للمجدول انتهى بخطأ؛ راجع سجل المضيف.",
            )
        )
    return (
        BackupScheduler(
            checked_at=checked,
            age_minutes=round(age, 2) if age is not None else None,
            state=state,
            next_due_at=_parse_datetime(heartbeat.get("next_due_at")),
            reason=heartbeat.get("reason") if isinstance(heartbeat.get("reason"), str) else None,
            error=heartbeat.get("error") if isinstance(heartbeat.get("error"), str) else None,
            policy_version=(
                int(heartbeat["policy_version"])
                if isinstance(heartbeat.get("policy_version"), int)
                else None
            ),
            stale=stale,
        ),
        warnings,
    )


def collect_status(
    db: Session,
    *,
    settings: BackupSettings | None = None,
    root: Path | None = None,
    now: datetime | None = None,
) -> BackupStatus:
    settings = settings or backup_settings_service.get_or_create_default(db)
    root = root or Path(get_settings().backup_status_root)
    now = now or datetime.now().astimezone()

    warnings: list[BackupWarning] = []
    status_file, status_error = _read_json(root / "backup-status.json")
    status_bad = status_error == "unreadable"
    if status_bad:
        warnings.append(
            BackupWarning(
                code="status_unreadable",
                message="تعذر قراءة ملف حالة النسخ الاحتياطي.",
            )
        )
    if not root.is_dir():
        warnings.append(
            BackupWarning(
                code="backup_root_missing",
                message="مجلد النسخ الاحتياطي غير متاح للقراءة.",
            )
        )

    sets = _sets(root)
    manifest_by_name = dict(sets)
    successful = [
        (name, data)
        for name, data in sorted(
            sets,
            key=lambda item: (_parse_datetime(item[1].get("finished_at")) or now, item[0]),
            reverse=True,
        )
        if data.get("status") == "success"
    ]
    last_success = _success(successful[0][0], successful[0][1], now) if successful else None

    checks = _checks(status_file)
    if last_success is not None and status_file and status_file.get("status") == "ok":
        if status_file.get("set_name") == last_success.set_name and checks is not None:
            last_success.verified = all(
                (
                    checks.database_dump_ok,
                    checks.attachments_ok,
                    checks.legacy_import_ok,
                    checks.manifest_ok,
                )
            )
    if last_success is not None and not last_success.verified:
        warnings.append(
            BackupWarning(
                code="verification_missing",
                message="لا يوجد تحقق ناجح مسجل لآخر نسخة ناجحة.",
            )
        )

    last_attempt = (
        _last_attempt_from_status(status_file, manifest_by_name, now)
        if status_file is not None
        else _last_attempt_from_manifests(sets, now)
    )

    lock = root / ".backup.lock"
    lock_age = None
    tried_lock = False
    try:
        lock_age = (now.timestamp() - lock.stat().st_mtime) / 3600
        tried_lock = lock.exists()
    except OSError:
        pass
    partial = False
    try:
        partial = any(
            entry.is_dir() and entry.name.endswith(".partial") for entry in root.iterdir()
        )
    except OSError:
        pass
    fresh_lock = bool(lock_age is not None and tried_lock and lock_age <= STALE_LOCK_HOURS)
    stale_lock = bool(lock_age is not None and tried_lock and lock_age > STALE_LOCK_HOURS)
    if stale_lock:
        warnings.append(
            BackupWarning(
                code="stale_lock",
                message="يوجد قفل نسخ احتياطي قديم (أكثر من 3 ساعات)؛ راجع سجل المضيف.",
            )
        )
    running = fresh_lock or partial

    scheduler, scheduler_warnings = _scheduler(root, now)
    warnings.extend(scheduler_warnings)
    next_due = _next_due(
        enabled=settings.enabled,
        schedule_time=settings.schedule_time,
        last_success=last_success,
        now=now,
        heartbeat_next=scheduler.next_due_at if scheduler else None,
    )

    failed_attempt = bool(
        last_attempt is not None
        and last_attempt.status == "failed"
        and (
            last_success is None
            or (
                last_attempt.finished_at is not None
                and last_attempt.finished_at > last_success.finished_at
            )
        )
    )
    if failed_attempt:
        warnings.append(
            BackupWarning(
                code="failed_backup",
                message="فشلت آخر محاولة نسخ احتياطي؛ راجع التفاصيل.",
            )
        )
    if running:
        state = "running"
    elif not settings.enabled:
        state = "disabled"
    elif failed_attempt or stale_lock or (status_bad and last_success is not None):
        state = "failed"
    elif last_success is None:
        state = "missing"
        warnings.append(
            BackupWarning(
                code="missing_backup",
                message="لا توجد نسخة احتياطية ناجحة بعد. شغّل النسخ اليدوي الموثق.",
            )
        )
    elif _age_hours(last_success.finished_at, now) > STALE_HOURS:
        state = "stale"
        warnings.append(
            BackupWarning(
                code="stale_backup",
                message="آخر نسخة ناجحة أقدم من 26 ساعة.",
            )
        )
    else:
        state = "ok"

    return BackupStatus(
        state=state,
        enabled=settings.enabled,
        schedule_time=settings.schedule_time,
        retention_sets=settings.retention_sets,
        backup_root=str(root),
        read_only=True,
        next_due_at=next_due,
        last_success=last_success,
        last_attempt=last_attempt,
        scheduler=scheduler,
        warnings=warnings,
    )
