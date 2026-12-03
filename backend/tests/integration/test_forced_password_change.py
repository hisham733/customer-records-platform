from __future__ import annotations

from tests.conftest import login, make_user, requires_db

pytestmark = requires_db


def test_forced_change_blocks_everything_but_the_three_allowed_actions(client, db):
    make_user(db, username="forced2", password="forced-password-1", must_change=True)
    assert login(client, "forced2", "forced-password-1").status_code == 200

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["must_change_password"] is True

    for path in ("/api/status", "/api/users"):
        response = client.get(path)
        assert response.status_code == 403
        assert response.json()["code"] == "password_change_required"

    changed = client.post(
        "/api/auth/change-password",
        json={"current_password": "forced-password-1", "new_password": "forced-password-2"},
    )
    assert changed.status_code == 204
    assert client.get("/api/auth/me").json()["user"]["must_change_password"] is False
    assert client.get("/api/status").status_code in (200, 503)


def test_forced_change_account_can_sign_out(client, db):
    make_user(db, username="forced3", password="forced-password-1", must_change=True)
    assert login(client, "forced3", "forced-password-1").status_code == 200
    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401
