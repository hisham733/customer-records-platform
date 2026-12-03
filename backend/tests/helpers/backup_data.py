from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path


def write_manifest(
    root: Path,
    name: str,
    *,
    status: str = "success",
    finished_at: str = "2026-11-26T02:04:12Z",
    app_version: str = "0.2.0",
    db_revision: str = "0009",
    customers: int = 8,
    attachments: int = 2,
    legacy: int = 1,
    error: str | None = None,
) -> Path:
    set_path = root / name
    (set_path / "attachments").mkdir(parents=True, exist_ok=True)
    (set_path / "legacy-import").mkdir(parents=True, exist_ok=True)
    (set_path / "database.dump").write_bytes(b"dump")
    data = {
        "schema_version": 1,
        "set_name": name,
        "status": status,
        "started_at": "2026-11-26T02:00:00Z",
        "finished_at": finished_at,
        "app_version": app_version,
        "db_revision": db_revision,
        "error": error,
        "database": {"table_rows": customers, "size_bytes": 128},
        "attachments": {"file_count": attachments, "size_bytes": 20},
        "legacy_import": {"file_count": legacy, "size_bytes": 10},
        "duration_seconds": 252,
    }
    (set_path / "manifest.json").write_text(json.dumps(data), encoding="utf-8")
    return set_path


def write_status(
    root: Path,
    *,
    set_name: str = "2026-11-26_020000",
    status: str = "ok",
    checked_at: str = "2026-11-26T02:10:00Z",
    checks: bool = True,
    error: str | None = None,
) -> None:
    data = {
        "schema_version": 1,
        "checked_at": checked_at,
        "set_name": set_name,
        "status": status,
        "database_dump_ok": checks,
        "attachments_ok": checks,
        "legacy_import_ok": checks,
        "manifest_ok": checks,
        "error": error,
        "next_backup_at": None,
    }
    (root / "backup-status.json").write_text(json.dumps(data), encoding="utf-8")


def write_heartbeat(
    root: Path,
    *,
    checked_at: str,
    state: str = "idle",
    next_due_at: str | None = "2026-11-27T02:00:00+08:00",
    reason: str | None = "not_due",
    error: str | None = None,
    policy_version: int = 1,
) -> None:
    data = {
        "schema_version": 1,
        "checked_at": checked_at,
        "state": state,
        "next_due_at": next_due_at,
        "reason": reason,
        "error": error,
        "policy_version": policy_version,
    }
    (root / "backup-scheduler.json").write_text(json.dumps(data), encoding="utf-8")


def iso(dt: datetime) -> str:
    return dt.astimezone(UTC).isoformat().replace("+00:00", "Z")
