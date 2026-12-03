from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def test_login_me_and_logout(client, admin):
    response = login(client, "admin", ADMIN_PASSWORD)
    assert response.status_code == 200
    assert response.json()["user"]["username"] == "admin"
    assert client.cookies.get("records_session")

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["must_change_password"] is False

    assert client.post("/api/auth/logout").status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_wrong_password_is_generic(client, admin):
    response = login(client, "admin", "wrong-password")
    assert response.status_code == 401
    assert response.json()["code"] == "invalid_credentials"


def test_unknown_username_is_generic(client, admin):
    response = login(client, "nobody", "wrong-password")
    assert response.status_code == 401
    assert response.json()["code"] == "invalid_credentials"


def test_inactive_account_is_generic(client, db):
    make_user(db, username="inactive", password="inactive-password", active=False)
    response = login(client, "inactive", "inactive-password")
    assert response.status_code == 401
    assert response.json()["code"] == "invalid_credentials"


def test_five_failures_lock_the_account(client, db):
    user = make_user(db, username="locked", password="locked-password-1")
    for _ in range(5):
        assert login(client, "locked", "wrong-password").status_code == 401

    locked = login(client, "locked", "locked-password-1")
    assert locked.status_code == 401
    assert locked.json()["code"] == "invalid_credentials"
    db.refresh(user)
    assert user.locked_until is not None


def test_lockout_expiry_allows_sign_in(client, db):
    user = make_user(db, username="expired", password="expired-password-1")
    user.locked_until = datetime.now(UTC) - timedelta(minutes=1)
    user.failed_login_count = 5
    db.commit()

    response = login(client, "expired", "expired-password-1")
    assert response.status_code == 200


def test_change_password_rejects_wrong_current(client, admin):
    login(client, "admin", ADMIN_PASSWORD)
    response = client.post(
        "/api/auth/change-password",
        json={"current_password": "wrong", "new_password": "another-password-123"},
    )
    assert response.status_code == 400
    assert response.json()["code"] == "invalid_current_password"


def test_change_password_rejects_short_password(client, admin):
    login(client, "admin", ADMIN_PASSWORD)
    response = client.post(
        "/api/auth/change-password",
        json={"current_password": ADMIN_PASSWORD, "new_password": "short"},
    )
    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


def test_self_change_keeps_current_session_and_ends_others(client, db):
    make_user(db, username="selfchange", password="self-change-pass-1")
    other = TestClient(client.app)
    with other:
        assert login(client, "selfchange", "self-change-pass-1").status_code == 200
        assert login(other, "selfchange", "self-change-pass-1").status_code == 200

        changed = client.post(
            "/api/auth/change-password",
            json={
                "current_password": "self-change-pass-1",
                "new_password": "self-change-pass-2",
            },
        )
        assert changed.status_code == 204
        assert client.get("/api/auth/me").status_code == 200
        # The other session row was deleted; its cookie must no longer work.
        assert other.get("/api/auth/me").status_code == 401


def test_forced_password_change_blocks_other_endpoints(client, db):
    make_user(
        db,
        username="forced",
        password="forced-password-1",
        must_change=True,
    )
    assert login(client, "forced", "forced-password-1").status_code == 200

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["must_change_password"] is True

    blocked = client.get("/api/status")
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "password_change_required"

    changed = client.post(
        "/api/auth/change-password",
        json={"current_password": "forced-password-1", "new_password": "forced-password-2"},
    )
    assert changed.status_code == 204
    assert client.get("/api/status").status_code == 200


def test_origin_mismatch_is_rejected(client):
    response = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "whatever"},
        headers={"Origin": "https://evil.example"},
    )
    assert response.status_code == 403
    assert response.json()["code"] == "origin_mismatch"
