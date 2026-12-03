from __future__ import annotations

from tests.conftest import requires_db

pytestmark = requires_db


def test_public_branding_defaults_and_etag(db_ready, client):
    response = client.get("/api/branding")
    assert response.status_code == 200
    body = response.json()
    assert body["accent_color"] == "#a84a26"
    assert body["accent_color_dark"] == "#be775c"
    assert body["accent_contrast"] == "#fff9f0"
    assert body["accent_contrast_dark"] == "#1e1915"
    assert body["is_default"] is True
    assert body["version"] == 1
    assert body["logo_url"].startswith("/api/branding/logo.png?v=1")
    assert set(body["icons"]) == {"180", "192", "512", "maskable"}

    etag = response.headers["etag"]
    again = client.get("/api/branding", headers={"If-None-Match": etag})
    assert again.status_code == 304


def test_public_icons_and_manifest(db_ready, client):
    for path in (
        "/api/branding/logo.png",
        "/api/branding/icon-180.png",
        "/api/branding/icon-192.png",
        "/api/branding/icon-512.png",
        "/api/branding/icon-maskable-512.png",
        "/api/branding/apple-touch-icon.png",
    ):
        response = client.get(path)
        assert response.status_code == 200, path
        assert response.headers["content-type"] == "image/png", path

    manifest = client.get("/api/branding/manifest.webmanifest")
    assert manifest.status_code == 200
    assert manifest.headers["content-type"].startswith("application/manifest+json")
    body = manifest.json()
    assert body["start_url"] == "/"
    assert body["display"] == "standalone"
    assert body["theme_color"] == "#a84a26"
    assert {icon["sizes"] for icon in body["icons"]} == {"192x192", "512x512"}
