from __future__ import annotations

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def test_permission_change_applies_on_next_request_without_sign_out(client, db, admin):
    make_user(
        db,
        username="nextaction",
        password="next-action-pass-1",
        permissions=["customers.view"],
    )
    viewer = client.__class__(client.app)
    with viewer:
        assert login(viewer, "nextaction", "next-action-pass-1").status_code == 200
        assert viewer.get("/api/status").status_code == 200

        assert login(client, "admin", ADMIN_PASSWORD).status_code == 200
        users = client.get("/api/users?q=nextaction").json()["users"]
        target_id = users[0]["id"]
        patched = client.patch(
            f"/api/users/{target_id}",
            json={"permissions": ["customers.view", "customers.create"]},
        )
        assert patched.status_code == 200

        me = viewer.get("/api/auth/me")
        assert me.status_code == 200
        assert me.json()["user"]["permissions"] == [
            "customers.view",
            "customers.create",
        ]


def test_new_standard_user_has_no_permissions(client, db, admin):
    make_user(db, username="emptyuser", password="empty-user-pass-1", permissions=[])
    assert login(client, "emptyuser", "empty-user-pass-1").status_code == 200
    me = client.get("/api/auth/me").json()["user"]
    assert me["permissions"] == []
