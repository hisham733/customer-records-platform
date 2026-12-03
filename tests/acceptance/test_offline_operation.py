from __future__ import annotations

import re
import urllib.request

import pytest

from .helpers import base_url, login_admin, require_stack, ssl_context

pytestmark = pytest.mark.acceptance

EXTERNAL_ASSET = re.compile(r'(?:src|href)\s*=\s*["\']https?://', re.IGNORECASE)


def test_status_and_session_work_without_internet():
    require_stack()
    session = login_admin()
    status, body = session.get("/api/status")
    assert status == 200, body
    assert body["offline_ok"] is True

    me_status, me = session.get("/api/auth/me")
    assert me_status == 200, me


def test_frontend_does_not_reference_external_assets():
    require_stack()
    with urllib.request.urlopen(f"{base_url()}/", timeout=20, context=ssl_context()) as response:
        html = response.read().decode("utf-8", errors="replace")
    assert not EXTERNAL_ASSET.search(html), "the page references an external asset"
