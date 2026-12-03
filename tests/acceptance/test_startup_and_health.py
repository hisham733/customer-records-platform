from __future__ import annotations

import pytest

from .helpers import compose, http, login_admin, require_stack, wait_healthy

pytestmark = pytest.mark.acceptance


def test_stack_becomes_healthy_within_three_minutes():
    require_stack()
    compose("up", "-d", "--build")
    healthy, elapsed = wait_healthy(180)
    assert healthy, "not all parts became healthy within 180 seconds"
    assert elapsed <= 180


def test_status_reports_all_parts_running_after_sign_in():
    require_stack()
    session = login_admin()
    status, body = session.get("/api/status")
    assert status == 200, body
    assert all(part["state"] == "running" for part in body["parts"].values()), body["parts"]
    assert body["offline_ok"] is True


def test_status_is_refused_without_a_session():
    require_stack()
    status, body = http("GET", "/api/status")
    assert status == 401, body
    assert body["code"] == "not_authenticated"
