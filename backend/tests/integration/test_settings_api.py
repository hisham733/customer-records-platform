from __future__ import annotations

import pytest
from sqlalchemy import select

from app.models.audit_event import AuditEvent
from app.schemas.app_settings import SettingsUpdate
from app.services import app_settings as app_settings_service
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.settings_audit import settings_payload as payload

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_public_defaults_and_admin_update(client, db, admin):
    public = client.get("/api/settings/public")
    assert public.status_code == 200
    defaults = public.json()
    assert defaults["app_name"] == "سجل العملاء"
    assert defaults["max_file_size_mb"] == 30
    assert len(defaults["allowed_extensions"]) == 11
    assert public.headers["etag"] == '"1"'

    admin_login(client)
    updated = client.put(
        "/api/settings",
        json=payload(app_name="سجل المكتب", app_short_name="المكتب", max_file_size_mb=5),
    )
    assert updated.status_code == 200, updated.json()
    assert updated.json()["version"] == 2
    assert updated.json()["max_file_size_bytes"] == 5 * 1_048_576

    changed = client.get("/api/settings/public").json()
    assert changed["app_name"] == "سجل المكتب"
    assert changed["max_file_size_mb"] == 5

    manifest = client.get("/api/branding/manifest.webmanifest").json()
    assert manifest["name"] == "سجل المكتب"
    assert manifest["short_name"] == "المكتب"

    events = list(
        db.execute(
            select(AuditEvent).where(AuditEvent.action == "settings.updated")
        ).scalars()
    )
    assert len(events) == 1
    assert events[0].audit_metadata["max_file_size_mb"] == 5
    assert events[0].actor_username == "admin"


@pytest.mark.parametrize(
    ("body", "code"),
    [
        (payload(app_name="   "), "app_name_required"),
        (payload(app_short_name="   "), "app_short_name_required"),
        (payload(allowed_extensions=[]), "no_extensions"),
        (payload(allowed_extensions=[".exe"]), "unknown_extension"),
        (payload(max_file_size_mb=0), "invalid_max_file_size"),
        (payload(max_file_size_mb=31), "max_file_size_above_ceiling"),
        (payload(app_name="x" * 61), "app_name_too_long"),
    ],
)
def test_validation_codes(client, admin, body, code):
    admin_login(client)
    response = client.put("/api/settings", json=body)
    assert response.status_code == 422
    assert response.json()["context"]["errors"][0]["code"] == code
    assert client.get("/api/settings/public").json()["max_file_size_mb"] == 30


def test_standard_user_with_flags_is_still_refused(client, db):
    make_user(
        db,
        username="settings-user",
        password="settings-pass-123",
        permissions=["settings.manage", "audit.view"],
    )
    assert login(client, "settings-user", "settings-pass-123").status_code == 200
    assert client.get("/api/settings").status_code == 403
    assert client.put("/api/settings", json=payload()).status_code == 403
    assert client.get("/api/audit/events").status_code == 403


def test_settings_change_rolls_back_when_audit_fails(db, admin, monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("audit unavailable")

    monkeypatch.setattr(app_settings_service.audit, "record", fail)
    with pytest.raises(RuntimeError):
        app_settings_service.update_settings(
            db,
            actor=admin,
            payload=SettingsUpdate(**payload(max_file_size_mb=5)),
        )
    db.rollback()
    assert app_settings_service.get_or_create_default(db).max_file_size_bytes == 31_457_280
