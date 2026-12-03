from __future__ import annotations

from tests.conftest import ADMIN_PASSWORD, login, requires_db

pytestmark = requires_db


def test_status_requires_a_session(client):
    response = client.get("/api/status")
    assert response.status_code == 401
    body = response.json()
    assert body["code"] == "not_authenticated"
    assert "parts" not in body


def test_status_is_visible_after_sign_in(client, admin):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200
    response = client.get("/api/status")
    assert response.status_code in (200, 503)
    assert "parts" in response.json()


def test_probe_endpoints_are_removed(client):
    assert client.get("/api/probe/latest").status_code == 404
    assert client.get("/api/probe/00000000-0000-0000-0000-000000000000").status_code == 404
    assert client.post("/api/probe", json={"label": "x", "payload": {}}).status_code == 404


def test_health_endpoints_remain_public(client):
    assert client.get("/healthz").status_code == 200
    assert client.get("/readyz").status_code in (200, 503)
