from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, event, func, select

from app.auth.sessions import create_session, validate_session
from app.database import get_engine, get_session, get_session_factory
from app.models.session import UserSession
from app.models.user import User
from tests.conftest import requires_db

pytestmark = requires_db


def _make_session(db, admin, *, last_seen_seconds: int = 0, expires_hours: int = 1):
    token, session = create_session(db, admin)
    now = datetime.now(UTC)
    session.last_seen_at = now - timedelta(seconds=last_seen_seconds)
    session.expires_at = now + timedelta(hours=expires_hours)
    db.commit()
    return token, session.id


def _validate_new_session(token: str):
    with get_session_factory()() as session:
        return validate_session(session, token)


def _stored_session(session_id):
    with get_session_factory()() as session:
        return session.get(UserSession, session_id)


def _mutate_after_initial_session_select(mutator):
    engine = get_engine()
    fired = [False]

    def after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        normalized = statement.lstrip().upper()
        if not fired[0] and normalized.startswith("SELECT") and "FROM SESSIONS" in normalized:
            fired[0] = True
            mutator()

    event.listen(engine, "after_cursor_execute", after_cursor_execute)
    return lambda: event.remove(engine, "after_cursor_execute", after_cursor_execute)


def _successful_session_updates():
    engine = get_engine()
    count = [0]

    def after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith("UPDATE SESSIONS") and cursor.rowcount == 1:
            count[0] += 1

    event.listen(engine, "after_cursor_execute", after_cursor_execute)
    return count, lambda: event.remove(engine, "after_cursor_execute", after_cursor_execute)


def test_touch_updates_once_after_interval_and_not_again(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=120)
    count, stop = _successful_session_updates()
    try:
        assert _validate_new_session(token) is not None
        first = _stored_session(session_id)
        assert first is not None
        assert count[0] == 1
        first_seen = first.last_seen_at

        assert _validate_new_session(token) is not None
        second = _stored_session(session_id)
        assert second is not None
        assert second.last_seen_at == first_seen
        assert count[0] == 1
    finally:
        stop()


def test_touch_does_not_write_inside_interval(db, admin):
    token, _session_id = _make_session(db, admin)
    count, stop = _successful_session_updates()
    try:
        assert _validate_new_session(token) is not None
        assert count[0] == 0
    finally:
        stop()


def test_last_seen_never_exceeds_request_timestamp(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=120)
    before = datetime.now(UTC)
    assert _validate_new_session(token) is not None
    after = datetime.now(UTC)
    stored = _stored_session(session_id)
    assert stored is not None
    assert before <= stored.last_seen_at <= after


def test_concurrent_requests_produce_at_most_one_successful_update(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=120)
    count, stop = _successful_session_updates()
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: _validate_new_session(token), range(2)))
        assert all(result is not None for result in results)
        assert count[0] == 1
        assert _stored_session(session_id) is not None
    finally:
        stop()


def test_idle_expiry_still_deletes_session(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=31 * 60)
    assert _validate_new_session(token) is None
    with get_session_factory()() as session:
        assert session.get(UserSession, session_id) is None


def test_absolute_expiry_still_deletes_session(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=0, expires_hours=0)
    # expires_hours=0 makes expires_at equal to the setup time; force it explicitly.
    with get_session_factory()() as session:
        stored = session.get(UserSession, session_id)
        assert stored is not None
        stored.expires_at = datetime.now(UTC) - timedelta(seconds=1)
        session.commit()
    assert _validate_new_session(token) is None
    with get_session_factory()() as session:
        assert session.get(UserSession, session_id) is None


def test_noop_refresh_does_not_commit_unrelated_pending_changes(db, admin):
    token, _session_id = _make_session(db, admin)
    with get_session_factory()() as pending:
        pending.add(
            User(
                username="pending-session-user",
                full_name="Pending",
                password_hash="unused",
                role="user",
                permissions=[],
                is_active=True,
                must_change_password=False,
            )
        )
        assert validate_session(pending, token) is not None
        with get_session_factory()() as probe:
            total = probe.scalar(
                select(func.count()).select_from(User).where(
                    User.username == "pending-session-user"
                )
            )
        assert total == 0
        pending.rollback()


def test_session_deleted_between_select_and_update_is_rejected(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=120)

    def delete_session():
        with get_session_factory()() as other:
            other.execute(delete(UserSession).where(UserSession.id == session_id))
            other.commit()

    stop = _mutate_after_initial_session_select(delete_session)
    try:
        assert _validate_new_session(token) is None
    finally:
        stop()


def test_concurrent_refresh_before_update_still_authenticates(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=120)

    def refresh_session():
        with get_session_factory()() as other:
            stored = other.get(UserSession, session_id)
            assert stored is not None
            stored.last_seen_at = datetime.now(UTC)
            other.commit()

    stop = _mutate_after_initial_session_select(refresh_session)
    try:
        assert _validate_new_session(token) is not None
    finally:
        stop()


def test_session_expired_between_select_and_update_is_rejected(db, admin):
    token, session_id = _make_session(db, admin, last_seen_seconds=120)

    def expire_session():
        with get_session_factory()() as other:
            stored = other.get(UserSession, session_id)
            assert stored is not None
            stored.expires_at = datetime.now(UTC) - timedelta(seconds=1)
            other.commit()

    stop = _mutate_after_initial_session_select(expire_session)
    try:
        assert _validate_new_session(token) is None
        with get_session_factory()() as other:
            assert other.get(UserSession, session_id) is None
    finally:
        stop()


def test_user_deactivated_between_select_and_update_is_rejected(db, admin):
    token, _session_id = _make_session(db, admin, last_seen_seconds=120)

    def deactivate_user():
        with get_session_factory()() as other:
            stored = other.get(User, admin.id)
            assert stored is not None
            stored.is_active = False
            other.commit()

    stop = _mutate_after_initial_session_select(deactivate_user)
    try:
        assert _validate_new_session(token) is None
    finally:
        stop()


def test_noop_refresh_is_cleaned_up_without_commit(db, admin):
    token, _session_id = _make_session(db, admin)
    pending = get_session()
    session = next(pending)
    try:
        session.add(
            User(
                username="cleanup-session-user",
                full_name="Cleanup",
                password_hash="unused",
                role="user",
                permissions=[],
                is_active=True,
                must_change_password=False,
            )
        )
        assert validate_session(session, token) is not None
        pending.close()
        with get_session_factory()() as probe:
            total = probe.scalar(
                select(func.count()).select_from(User).where(
                    User.username == "cleanup-session-user"
                )
            )
        assert total == 0
    finally:
        pending.close()
