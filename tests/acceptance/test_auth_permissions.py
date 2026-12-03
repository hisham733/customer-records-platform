from __future__ import annotations

import time

import pytest

from .helpers import ApiSession, login_admin, require_stack, unique_label

pytestmark = pytest.mark.acceptance

PASSWORD = "acceptance-pass-123"


def create_user(admin: ApiSession, username: str, permissions: list[str]) -> dict:
    status, body = admin.post(
        "/api/users",
        {
            "username": username,
            "full_name": f"User {username}",
            "role": "user",
            "permissions": permissions,
            "password": PASSWORD,
        },
    )
    assert status == 201, body
    return body


def test_admin_controls_permissions_and_backend_enforces_them():
    require_stack()
    admin = login_admin()
    username = unique_label("viewer").replace("-", "_")[:40]
    created = create_user(admin, username, ["customers.view"])

    viewer = ApiSession()
    status, body = viewer.post("/api/auth/login", {"username": username, "password": PASSWORD})
    assert status == 200, body
    assert body["user"]["permissions"] == ["customers.view"]

    changed, changed_body = viewer.post(
        "/api/auth/change-password",
        {"current_password": PASSWORD, "new_password": PASSWORD + "-next"},
    )
    assert changed == 204, changed_body

    assert viewer.get("/api/status")[0] == 200
    forbidden_status, forbidden = viewer.get("/api/users")
    assert forbidden_status == 403, forbidden
    assert forbidden["context"]["missing_permission"] == "users.manage"

    start = time.monotonic()
    patched = admin.patch(
        f"/api/users/{created['id']}",
        {"permissions": ["customers.view", "customers.create"]},
    )
    assert patched[0] == 200, patched[1]
    me_status, me = viewer.get("/api/auth/me")
    assert me_status == 200, me
    assert "customers.create" in me["user"]["permissions"]
    assert time.monotonic() - start < 5

    admin.delete(f"/api/users/{created['id']}")


def test_auto_view_grant_is_returned_by_the_server():
    require_stack()
    admin = login_admin()
    username = unique_label("editor").replace("-", "_")[:40]
    created = create_user(admin, username, ["customers.edit"])
    assert created["permissions"] == ["customers.view", "customers.edit"]
    admin.delete(f"/api/users/{created['id']}")


def test_five_failures_lock_the_account():
    require_stack()
    admin = login_admin()
    username = unique_label("locked").replace("-", "_")[:40]
    created = create_user(admin, username, [])

    attacker = ApiSession()
    for _ in range(5):
        status, _ = attacker.post(
            "/api/auth/login", {"username": username, "password": "wrong-password"}
        )
        assert status == 401

    status, body = attacker.post(
        "/api/auth/login", {"username": username, "password": PASSWORD}
    )
    assert status == 423, body
    assert body["code"] == "account_locked"

    admin.delete(f"/api/users/{created['id']}")


def test_probe_and_unauthenticated_status_are_gone():
    require_stack()
    anonymous = ApiSession()
    assert anonymous.get("/api/status")[0] == 401
    assert anonymous.get("/api/probe/latest")[0] == 404
    assert anonymous.post("/api/probe", {"label": "x", "payload": {}})[0] == 404
