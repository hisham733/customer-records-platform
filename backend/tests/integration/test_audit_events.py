from __future__ import annotations

import time
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy import select, text
from sqlalchemy.exc import DBAPIError

from app.models.audit_event import AuditEvent
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.attachment_data import PDF_BYTES, upload_files

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_sign_in_failure_is_recorded_without_password(client, db):
    response = login(client, "nobody", "wrong-password")
    assert response.status_code == 401
    event = db.execute(
        select(AuditEvent).where(AuditEvent.action == "auth.login_failed")
    ).scalar_one()
    assert event.actor_user_id is None
    assert event.actor_username == "nobody"
    assert event.audit_metadata["reason"] == "invalid_credentials"
    assert "wrong-password" not in str(event.audit_metadata)


def test_customer_and_attachment_changes_are_minimal(client, db, admin, attachment_root):
    admin_login(client)
    created = client.post(
        "/api/customers",
        json={"raw_house_number": "81", "full_name": "أحمد", "block": "1", "notes": "سر لا يسجل"},
    ).json()
    upload = client.post(
        f"/api/customers/{created['id']}/attachments",
        files=upload_files(("secret.pdf", PDF_BYTES, "application/pdf")),
    )
    assert upload.status_code == 200, upload.json()
    attachment = upload.json()["results"][0]["attachment"]
    assert client.delete(f"/api/attachments/{attachment['id']}").status_code == 204
    client.post(
        f"/api/customers/{created['id']}/attachments",
        files=upload_files(("keep.pdf", PDF_BYTES, "application/pdf")),
    )
    assert client.delete(f"/api/customers/{created['id']}").status_code == 204

    events = list(db.execute(select(AuditEvent)).scalars())
    actions = {event.action for event in events}
    assert "customer.created" in actions
    assert "customer.deleted" in actions
    assert "attachment.uploaded" in actions
    assert "attachment.deleted" in actions
    assert "سر لا يسجل" not in str([event.audit_metadata for event in events])
    deleted = next(event for event in events if event.action == "customer.deleted")
    assert deleted.audit_metadata["attachment_count"] == 1


def test_user_settings_and_branding_changes_are_recorded(client, db, admin):
    admin_login(client)
    user = client.post(
        "/api/users",
        json={
            "username": "audited",
            "full_name": "Audited User",
            "role": "user",
            "permissions": [],
            "password": "audited-pass-123",
        },
    )
    assert user.status_code == 201, user.json()
    assert client.put(
        "/api/settings",
        json={
            "app_name": "سجل العملاء",
            "app_short_name": "السجل",
            "allowed_extensions": [
                ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".doc"
            ],
            "max_file_size_mb": 10,
        },
    ).status_code == 200
    assert client.put("/api/branding", data={"accent_color": "#3f6b5a"}).status_code == 200

    actions = {
        event.action for event in db.execute(select(AuditEvent)).scalars()
    }
    assert {"user.created", "settings.updated", "branding.updated"} <= actions


def test_deleting_user_with_audit_activity_preserves_history(client, db, admin):
    from uuid import UUID

    from app.models.user import User
    from tests.conftest import login as sign_in

    admin_login(client)
    username = "audit_delete_target"
    created = client.post(
        "/api/users",
        json={
            "username": username,
            "full_name": "Audit Delete Target",
            "role": "user",
            "permissions": [],
            "password": "audit-delete-pass-123",
        },
    ).json()
    assert created["id"]

    target = TestClient(client.app)
    with target:
        assert sign_in(target, username, "audit-delete-pass-123").status_code == 200

    assert client.delete(f"/api/users/{created['id']}").status_code == 204
    db.expire_all()
    assert db.get(User, UUID(created["id"])) is None
    events = list(
        db.execute(select(AuditEvent).where(AuditEvent.actor_username == username)).scalars()
    )
    assert events
    assert all(event.actor_user_id is None for event in events)


def test_activity_filters_and_permissions(client, db, admin):
    admin_login(client)
    client.post("/api/customers", json={"raw_house_number": "82", "full_name": "فلتر", "block": "1"})
    response = client.get(
        "/api/audit/events",
        params={"action": "customer.created", "actor": "admin", "page_size": 1},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["action"] == "customer.created"
    assert body["items"][0]["actor"]["username"] == "admin"

    make_user(db, username="plain", password="plain-pass-123")
    assert login(client, "plain", "plain-pass-123").status_code == 200
    assert client.get("/api/audit/events").status_code == 403


def test_audit_events_are_append_only(client, db, admin):
    admin_login(client)
    client.post("/api/customers", json={"raw_house_number": "83", "full_name": "ثابت", "block": "1"})
    event = db.execute(select(AuditEvent)).scalars().first()
    assert event is not None
    with pytest.raises(DBAPIError):
        db.execute(
            text("UPDATE audit_events SET action = 'changed' WHERE id = :id"),
            {"id": event.id},
        )
        db.commit()
    db.rollback()
    with pytest.raises(DBAPIError):
        db.execute(text("DELETE FROM audit_events WHERE id = :id"), {"id": event.id})
        db.commit()
    db.rollback()


def test_activity_page_at_ten_thousand_events(client, db, admin):
    admin_login(client)
    db.add_all(
        [
            AuditEvent(
                actor_username="bulk",
                actor_full_name="Bulk",
                action="customer.created",
                entity_type="customer",
                entity_id=str(index),
                audit_metadata={"house_number": str(index)},
            )
            for index in range(10_000)
        ]
    )
    db.commit()
    started = time.monotonic()
    response = client.get("/api/audit/events", params={"page_size": 50})
    elapsed = time.monotonic() - started
    assert response.status_code == 200
    assert len(response.json()["items"]) == 50
    assert elapsed < 2.0, f"activity page took {elapsed:.2f}s"


def test_import_is_audited_at_job_level(client, db, admin, import_staging_root):
    admin_login(client)
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(["Raw House Number", "Full Name"])
    sheet.append(["93", "مستورد"])
    buffer = BytesIO()
    workbook.save(buffer)
    response = client.post(
        "/api/excel/import",
        files={
            "file": (
                "audit.xlsx",
                buffer.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert response.status_code == 202, response.json()
    actions = {
        event.action
        for event in db.execute(select(AuditEvent)).scalars()
        if event.action.startswith("import.")
    }
    assert "import.started" in actions
    assert "import.completed" in actions
    row_events = [
        event
        for event in db.execute(select(AuditEvent)).scalars()
        if event.action == "attachment.uploaded"
    ]
    assert row_events == []
