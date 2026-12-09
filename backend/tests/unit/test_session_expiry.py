from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.auth.sessions import is_session_valid, session_touch_interval

NOW = datetime(2026, 11, 23, 12, 0, tzinfo=UTC)


def test_valid_inside_both_windows():
    assert is_session_valid(
        expires_at=NOW + timedelta(hours=1),
        last_seen_at=NOW - timedelta(minutes=10),
        now=NOW,
        idle_minutes=30,
    )


def test_idle_expiry_invalidates():
    assert not is_session_valid(
        expires_at=NOW + timedelta(hours=1),
        last_seen_at=NOW - timedelta(minutes=31),
        now=NOW,
        idle_minutes=30,
    )


def test_absolute_expiry_invalidates():
    assert not is_session_valid(
        expires_at=NOW,
        last_seen_at=NOW,
        now=NOW,
        idle_minutes=30,
    )


def test_boundary_is_still_valid():
    assert is_session_valid(
        expires_at=NOW + timedelta(seconds=1),
        last_seen_at=NOW - timedelta(minutes=30) + timedelta(seconds=1),
        now=NOW,
        idle_minutes=30,
    )


def test_touch_interval_is_bounded_and_derived_from_idle_time():
    assert session_touch_interval(30) == timedelta(seconds=60)
    assert session_touch_interval(5) == timedelta(seconds=30)
    assert session_touch_interval(1) == timedelta(seconds=6)
