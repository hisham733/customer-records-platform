from __future__ import annotations

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def test_deactivation_ends_sessions(client, db, admin):
    make_user(db, username="deactivated", password="deactivate-pass-1")
    user_client = client.__class__(client.app)
    with user_client:
        assert login(user_client, "deactivated", "deactivate-pass-1").status_code == 200
        assert login(client, "admin", ADMIN_PASSWORD).status_code == 200

        target = client.get("/api/users?q=deactivated").json()["users"][0]
        response = client.patch(f"/api/users/{target['id']}", json={"is_active": False})
        assert response.status_code == 200

        assert user_client.get("/api/auth/me").status_code == 401
        assert login(user_client, "deactivated", "deactivate-pass-1").status_code == 401


def test_admin_password_reset_ends_target_sessions(client, db, admin):
    make_user(db, username="resetme", password="reset-me-pass-1")
    user_client = client.__class__(client.app)
    with user_client:
        assert login(user_client, "resetme", "reset-me-pass-1").status_code == 200
        assert login(client, "admin", ADMIN_PASSWORD).status_code == 200

        target = client.get("/api/users?q=resetme").json()["users"][0]
        reset = client.post(
            f"/api/users/{target['id']}/reset-password",
            json={"new_password": "reset-me-pass-2"},
        )
        assert reset.status_code == 204
        assert user_client.get("/api/auth/me").status_code == 401

        assert login(user_client, "resetme", "reset-me-pass-1").status_code == 401
        fresh = login(user_client, "resetme", "reset-me-pass-2")
        assert fresh.status_code == 200
        assert fresh.json()["user"]["must_change_password"] is True


def test_self_change_keeps_only_the_current_session(client, db):
    make_user(db, username="selfkeep", password="self-keep-pass-1")
    first = client.__class__(client.app)
    second = client.__class__(client.app)
    with first, second:
        assert login(first, "selfkeep", "self-keep-pass-1").status_code == 200
        assert login(second, "selfkeep", "self-keep-pass-1").status_code == 200

        changed = first.post(
            "/api/auth/change-password",
            json={"current_password": "self-keep-pass-1", "new_password": "self-keep-pass-2"},
        )
        assert changed.status_code == 204
        assert first.get("/api/auth/me").status_code == 200
        assert second.get("/api/auth/me").status_code == 401
