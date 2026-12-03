from __future__ import annotations

from sqlalchemy import select

from app.models.audit_event import AuditEvent
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_settings_and_status_are_admin_only(client, db, admin):
    admin_login(client)
    settings = client.get("/api/backup/settings")
    assert settings.status_code == 200
    assert settings.json()["enabled"] is True
    assert settings.json()["retention_sets"] == 30

    updated = client.put(
        "/api/backup/settings",
        json={"enabled": False, "schedule_time": "03:15", "retention_sets": 14},
    )
    assert updated.status_code == 200, updated.json()
    assert updated.json()["version"] == 2
    assert updated.json()["schedule_time"] == "03:15"

    status = client.get("/api/backup/status")
    assert status.status_code == 200
    assert status.json()["state"] in {"ok", "stale", "failed", "missing", "running", "disabled"}
    assert status.json()["read_only"] is True

    events = list(
        db.execute(
            select(AuditEvent).where(AuditEvent.action == "backup.settings_updated")
        ).scalars()
    )
    assert len(events) == 1
    assert events[0].audit_metadata["retention_sets"] == 14

    make_user(
        db,
        username="backup-user",
        password="backup-pass-123",
        permissions=["backup.manage", "backup.view"],
    )
    assert login(client, "backup-user", "backup-pass-123").status_code == 200
    assert client.get("/api/backup/settings").status_code == 403
    assert client.put(
        "/api/backup/settings",
        json={"enabled": True, "schedule_time": "02:00", "retention_sets": 30},
    ).status_code == 403
    assert client.get("/api/backup/status").status_code == 403


def test_invalid_backup_settings_are_rejected(client, admin):
    admin_login(client)
    for body, code in (
        (
            {"enabled": True, "schedule_time": "24:00", "retention_sets": 30},
            "invalid_schedule_time",
        ),
        (
            {"enabled": True, "schedule_time": "02:00", "retention_sets": 0},
            "invalid_retention_sets",
        ),
        (
            {"enabled": True, "schedule_time": "02:00", "retention_sets": 366},
            "invalid_retention_sets",
        ),
    ):
        response = client.put("/api/backup/settings", json=body)
        assert response.status_code == 422
        assert response.json()["context"]["errors"][0]["code"] == code


def test_backup_sets_and_restore_confirmation(client, admin):
    admin_login(client)
    sets = client.get("/api/backup/sets")
    assert sets.status_code == 200
    assert isinstance(sets.json()["sets"], list)

    state = client.get("/api/backup/restore/status")
    assert state.status_code == 200
    assert state.json()["status"] in {"idle", "running", "success", "failed"}

    mismatch = client.post(
        "/api/backup/restore",
        json={"set_name": "2099-01-01_000000", "confirmation": "wrong"},
    )
    assert mismatch.status_code == 422

    missing = client.post(
        "/api/backup/restore",
        json={"set_name": "2099-01-01_000000", "confirmation": "2099-01-01_000000"},
    )
    assert missing.status_code == 422
