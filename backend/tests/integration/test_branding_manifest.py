from __future__ import annotations

from tests.conftest import requires_db

pytestmark = requires_db


def test_manifest_is_arabic_rtl(db_ready, client):
    response = client.get("/api/branding/manifest.webmanifest")
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "سجل العملاء"
    assert body["short_name"] == "السجل"
    assert body["description"] == "سجل العملاء والمستندات للمكتب"
    assert body["lang"] == "ar"
    assert body["dir"] == "rtl"
    assert body["start_url"] == "/"
