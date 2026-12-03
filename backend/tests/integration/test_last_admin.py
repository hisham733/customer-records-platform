from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import func, select

from app.models.user import User
from app.schemas.errors import LastAdmin
from app.schemas.users import UserUpdate
from app.services.users import update_user
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def test_last_active_admin_cannot_be_deactivated_demoted_or_deleted(client, admin):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200
    admin_id = str(admin.id)

    deactivate = client.patch(f"/api/users/{admin_id}", json={"is_active": False})
    assert deactivate.status_code == 409
    assert deactivate.json()["code"] == "last_admin"

    demote = client.patch(f"/api/users/{admin_id}", json={"role": "user"})
    assert demote.status_code == 409
    assert demote.json()["code"] == "last_admin"

    delete = client.delete(f"/api/users/{admin_id}")
    assert delete.status_code == 409
    assert delete.json()["code"] == "last_admin"

    me = client.get("/api/auth/me").json()["user"]
    assert me["role"] == "admin"
    assert me["is_active"] is True


def test_demoting_one_of_two_admins_succeeds(client, db, admin):
    make_user(db, username="admin2", password="admin2-password-1", role="admin")
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200

    users = client.get("/api/users?q=admin2").json()["users"]
    response = client.patch(f"/api/users/{users[0]['id']}", json={"role": "user"})
    assert response.status_code == 200
    assert response.json()["role"] == "user"


def test_concurrent_demotions_leave_one_active_admin(db, admin):
    from app.database import get_session_factory

    other = make_user(db, username="admin2", password="admin2-password-1", role="admin")
    factory = get_session_factory()
    barrier = threading.Barrier(2)

    def demote(target_id, actor_id):
        with factory() as session:
            target = session.get(User, target_id)
            actor = session.get(User, actor_id)
            barrier.wait(timeout=10)
            try:
                update_user(session, target, UserUpdate(role="user"), actor)
                return "ok"
            except LastAdmin:
                session.rollback()
                return "last_admin"

    with ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(demote, other.id, admin.id)
        second = pool.submit(demote, admin.id, other.id)
        results = [first.result(timeout=30), second.result(timeout=30)]

    assert sorted(results) == ["last_admin", "ok"]

    with factory() as session:
        active_admins = session.execute(
            select(func.count(User.id)).where(User.role == "admin", User.is_active.is_(True))
        ).scalar_one()
    assert active_admins == 1
