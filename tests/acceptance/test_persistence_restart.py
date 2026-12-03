from __future__ import annotations

import os
import time

import pytest

from .helpers import compose, data_root, login_admin, require_stack, wait_healthy

pytestmark = pytest.mark.acceptance

CYCLES = int(os.getenv("ACCEPTANCE_CYCLES", "2"))


def test_session_and_managed_files_survive_restart_and_rebuild():
    require_stack()
    session = login_admin()
    status, me = session.get("/api/auth/me")
    assert status == 200, me
    username = me["user"]["username"]

    managed = data_root() / "attachments"
    managed.mkdir(parents=True, exist_ok=True)
    marker = managed / f"acceptance-{int(time.time() * 1000)}.txt"
    marker.write_text("persistence check", encoding="utf-8")

    staged = data_root() / "legacy-import"
    staged.mkdir(parents=True, exist_ok=True)
    staged_file = staged / "acceptance-staged.txt"
    staged_file.write_text("staged", encoding="utf-8")

    try:
        for cycle in range(CYCLES):
            compose("restart")
            healthy, _ = wait_healthy(180)
            assert healthy, f"stack unhealthy after restart cycle {cycle + 1}"
            status, me = session.get("/api/auth/me")
            assert status == 200, me
            assert me["user"]["username"] == username
            assert marker.exists(), "managed attachment test file was lost"
            assert staged_file.exists(), "staged legacy import file was lost"

            compose("up", "-d", "--build")
            healthy, _ = wait_healthy(180)
            assert healthy, f"stack unhealthy after rebuild cycle {cycle + 1}"
            status, me = session.get("/api/auth/me")
            assert status == 200, me
            assert marker.exists()
    finally:
        marker.unlink(missing_ok=True)
        staged_file.unlink(missing_ok=True)
