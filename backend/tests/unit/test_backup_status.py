from __future__ import annotations

import os
from datetime import UTC, datetime, timedelta

from app.models.backup_settings import BackupSettings
from app.services.backup_status import collect_status
from tests.helpers.backup_data import write_heartbeat, write_manifest, write_status

NOW = datetime(2026, 11, 26, 10, 0, tzinfo=UTC)


def settings(*, enabled: bool = True) -> BackupSettings:
    return BackupSettings(
        id=1,
        enabled=enabled,
        schedule_time="02:00",
        retention_sets=30,
        version=1,
        updated_at=NOW,
    )


def test_ok_state_exposes_last_set_and_verification(tmp_path):
    write_manifest(tmp_path, "2026-11-26_020000", finished_at="2026-11-26T02:04:12Z")
    write_status(tmp_path, set_name="2026-11-26_020000", checked_at="2026-11-26T02:10:00Z")
    write_heartbeat(tmp_path, checked_at="2026-11-26T09:55:00Z")

    result = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert result.state == "ok"
    assert result.last_success is not None
    assert result.last_success.set_name == "2026-11-26_020000"
    assert result.last_success.verified is True
    assert result.last_success.customers == 8
    assert result.last_attempt is not None
    assert result.last_attempt.status == "success"
    assert result.scheduler is not None
    assert result.scheduler.stale is False
    assert result.warnings == []


def test_stale_success_becomes_stale(tmp_path):
    write_manifest(tmp_path, "2026-11-24_020000", finished_at="2026-11-24T02:04:12Z")
    write_heartbeat(tmp_path, checked_at="2026-11-26T09:55:00Z")
    result = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert result.state == "stale"
    assert "stale_backup" in {warning.code for warning in result.warnings}


def test_failed_attempt_newer_than_success(tmp_path):
    write_manifest(tmp_path, "2026-11-26_020000", finished_at="2026-11-26T02:04:12Z")
    write_status(
        tmp_path,
        set_name="2026-11-26_090000",
        status="failed",
        checked_at="2026-11-26T09:10:00Z",
        error="disk full",
    )
    write_heartbeat(tmp_path, checked_at="2026-11-26T09:55:00Z")
    result = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert result.state == "failed"
    assert result.last_attempt is not None
    assert result.last_attempt.status == "failed"
    assert result.last_attempt.error == "disk full"


def test_missing_and_unreadable_are_not_ok(tmp_path):
    write_manifest(tmp_path, "2026-11-26_020000", finished_at="2026-11-26T02:04:12Z")
    (tmp_path / "backup-status.json").write_text("{not-json", encoding="utf-8")
    result = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert result.state == "failed"
    assert "status_unreadable" in {warning.code for warning in result.warnings}

    empty = tmp_path / "empty"
    empty.mkdir()
    result = collect_status(None, settings=settings(), root=empty, now=NOW)
    assert result.state == "missing"


def test_disabled_and_running_precedence(tmp_path):
    write_manifest(tmp_path, "2026-11-26_020000", finished_at="2026-11-26T02:04:12Z")
    write_heartbeat(tmp_path, checked_at="2026-11-26T09:55:00Z")
    disabled = collect_status(None, settings=settings(enabled=False), root=tmp_path, now=NOW)
    assert disabled.state == "disabled"

    lock = tmp_path / ".backup.lock"
    lock.write_text("locked", encoding="utf-8")
    fresh = (NOW - timedelta(minutes=10)).timestamp()
    os.utime(lock, (fresh, fresh))
    running = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert running.state == "running"


def test_stale_lock_fails_and_old_partial_runs(tmp_path):
    write_manifest(tmp_path, "2026-11-26_020000", finished_at="2026-11-26T02:04:12Z")
    write_heartbeat(tmp_path, checked_at="2026-11-26T09:55:00Z")
    lock = tmp_path / ".backup.lock"
    lock.write_text("old", encoding="utf-8")
    old = (NOW - timedelta(hours=4)).timestamp()
    os.utime(lock, (old, old))
    result = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert result.state == "failed"
    assert "stale_lock" in {warning.code for warning in result.warnings}

    lock.unlink()
    (tmp_path / "2026-11-26_100000.partial").mkdir()
    result = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert result.state == "running"


def test_missing_and_stale_heartbeat_warns(tmp_path):
    write_manifest(tmp_path, "2026-11-26_020000", finished_at="2026-11-26T02:04:12Z")
    write_heartbeat(tmp_path, checked_at="2026-11-26T08:00:00Z")
    stale = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert stale.scheduler is not None
    assert stale.scheduler.stale is True
    assert "scheduler_stale" in {warning.code for warning in stale.warnings}

    (tmp_path / "backup-scheduler.json").unlink()
    missing = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert missing.scheduler is None
    assert "scheduler_missing" in {warning.code for warning in missing.warnings}


def test_malformed_manifest_and_heartbeat_are_read_only_safe(tmp_path):
    (tmp_path / "2026-11-26_020000").mkdir()
    (tmp_path / "2026-11-26_020000" / "manifest.json").write_text("{bad", encoding="utf-8")
    (tmp_path / "backup-scheduler.json").write_text("{bad", encoding="utf-8")
    result = collect_status(None, settings=settings(), root=tmp_path, now=NOW)
    assert result.state == "missing"
    assert "scheduler_unreadable" in {warning.code for warning in result.warnings}
