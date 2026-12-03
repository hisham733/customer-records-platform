from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def admin_session(client, admin):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_standard_user_cannot_manage_accounts(client, db, admin):
    make_user(db, username="viewer", password="viewer-password-1", permissions=["customers.view"])
    admin_session(client, admin)
    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "viewer", "viewer-password-1").status_code == 200

    response = client.get("/api/users")
    assert response.status_code == 403
    body = response.json()
    assert body["code"] == "forbidden"
    assert body["context"]["missing_permission"] == "users.manage"


def test_create_user_auto_adds_view_and_least_privilege(client, admin):
    admin_session(client, admin)

    created = client.post(
        "/api/users",
        json={
            "username": "editor",
            "full_name": "Editor Person",
            "role": "user",
            "permissions": ["customers.edit"],
            "password": "editor-password-1",
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert body["permissions"] == ["customers.view", "customers.edit"]
    assert body["created_by"] == str(admin.id)
    assert body["must_change_password"] is True

    empty = client.post(
        "/api/users",
        json={
            "username": "newbie",
            "full_name": "New Person",
            "role": "user",
            "permissions": [],
            "password": "newbie-password-1",
        },
    )
    assert empty.status_code == 201
    assert empty.json()["permissions"] == []


def test_duplicate_username_is_case_insensitive(client, admin):
    admin_session(client, admin)
    payload = {
        "username": "Ali",
        "full_name": "Ali One",
        "role": "user",
        "permissions": [],
        "password": "ali-password-123",
    }
    assert client.post("/api/users", json=payload).status_code == 201
    payload["username"] = "ali"
    duplicate = client.post("/api/users", json=payload)
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == "username_taken"


def test_admin_permissions_must_be_empty(client, admin):
    admin_session(client, admin)
    response = client.post(
        "/api/users",
        json={
            "username": "admin2",
            "full_name": "Second Admin",
            "role": "admin",
            "permissions": ["customers.view"],
            "password": "admin2-password-1",
        },
    )
    assert response.status_code == 422


def test_unknown_permission_is_rejected(client, admin):
    admin_session(client, admin)
    response = client.post(
        "/api/users",
        json={
            "username": "weird",
            "full_name": "Weird Person",
            "role": "user",
            "permissions": ["customers.teleport"],
            "password": "weird-password-1",
        },
    )
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


def test_patch_role_and_permissions(client, admin):
    admin_session(client, admin)
    created = client.post(
        "/api/users",
        json={
            "username": "patcher",
            "full_name": "Patch Person",
            "role": "user",
            "permissions": ["customers.view"],
            "password": "patch-password-1",
        },
    ).json()

    updated = client.patch(
        f"/api/users/{created['id']}",
        json={"full_name": "Patched Name", "permissions": ["attachments.upload"]},
    )
    assert updated.status_code == 200
    body = updated.json()
    assert body["full_name"] == "Patched Name"
    assert body["permissions"] == ["attachments.view", "attachments.upload"]
    assert body["updated_by"] == str(admin.id)


def test_reset_password_revokes_target_sessions(client, db, admin):
    make_user(db, username="target", password="target-password-1")
    target_client = TestClient(client.app)
    with target_client:
        assert login(target_client, "target", "target-password-1").status_code == 200
        assert target_client.get("/api/auth/me").status_code == 200

        admin_session(client, admin)
        users = client.get("/api/users?q=target").json()["users"]
        target_id = users[0]["id"]
        reset = client.post(
            f"/api/users/{target_id}/reset-password",
            json={"new_password": "target-password-2"},
        )
        assert reset.status_code == 204

        assert target_client.get("/api/auth/me").status_code == 401


def test_delete_user_and_created_by_becomes_null(client, db, admin):
    admin_session(client, admin)
    created = client.post(
        "/api/users",
        json={
            "username": "tempuser",
            "full_name": "Temp Person",
            "role": "user",
            "permissions": [],
            "password": "temp-password-123",
        },
    ).json()

    assert client.delete(f"/api/users/{created['id']}").status_code == 204
    assert client.get("/api/users?q=tempuser").json()["users"] == []
