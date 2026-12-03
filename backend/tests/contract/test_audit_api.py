from __future__ import annotations

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_activity_rejects_bad_filters_and_non_admin(client, db, admin):
    admin_login(client)
    assert client.get("/api/audit/events", params={"action": "not.an.action"}).status_code == 422
    assert (
        client.get(
            "/api/audit/events",
            params={"from": "2026-11-27", "to": "2026-11-26"},
        ).status_code
        == 422
    )
    assert client.get("/api/audit/events", params={"page_size": 201}).status_code == 422

    make_user(db, username="audit-plain", password="audit-plain-123")
    assert login(client, "audit-plain", "audit-plain-123").status_code == 200
    assert client.get("/api/audit/events").status_code == 403
