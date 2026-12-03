from __future__ import annotations

from pathlib import Path

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db

ASSETS = Path(__file__).resolve().parents[2] / "app" / "assets" / "branding"


def icon_files() -> dict:
    return {
        "logo": ("logo.png", (ASSETS / "logo.png").read_bytes(), "image/png"),
        "icon_180": ("icon-180.png", (ASSETS / "icon-180.png").read_bytes(), "image/png"),
        "icon_192": ("icon-192.png", (ASSETS / "icon-192.png").read_bytes(), "image/png"),
        "icon_512": ("icon-512.png", (ASSETS / "icon-512.png").read_bytes(), "image/png"),
        "icon_maskable_512": (
            "icon-maskable-512.png",
            (ASSETS / "icon-maskable-512.png").read_bytes(),
            "image/png",
        ),
    }


def test_admin_changes_accent_and_logo_then_resets(db, admin, client):
    login(client, "admin", ADMIN_PASSWORD)

    accent = client.put("/api/branding", data={"accent_color": "#3f6b5a"})
    assert accent.status_code == 200
    assert accent.json()["accent_color"] == "#3f6b5a"
    assert accent.json()["version"] == 2
    assert accent.json()["is_default"] is True

    logo = client.put("/api/branding", files=icon_files())
    assert logo.status_code == 200
    body = logo.json()
    assert body["is_default"] is False
    assert body["version"] == 3
    assert body["logo_url"].endswith("?v=3")

    manifest = client.get("/api/branding/manifest.webmanifest")
    assert manifest.json()["theme_color"] == "#3f6b5a"

    reset = client.delete("/api/branding")
    assert reset.status_code == 204
    after = client.get("/api/branding").json()
    assert after["is_default"] is True
    assert after["accent_color"] == "#a84a26"
    assert after["version"] == 4


def test_standard_user_cannot_change_branding(db, client):
    make_user(db, username="viewer", password="viewer-password-123")
    login(client, "viewer", "viewer-password-123")
    response = client.put("/api/branding", data={"accent_color": "#3f6b5a"})
    assert response.status_code == 403


def test_invalid_and_incomplete_branding_is_rejected(db, admin, client):
    login(client, "admin", ADMIN_PASSWORD)
    before = client.get("/api/branding").json()["version"]

    low = client.put("/api/branding", data={"accent_color": "#ffff00"})
    assert low.status_code == 422
    assert low.json()["context"]["errors"][0]["code"] == "low_contrast_accent"

    partial = icon_files()
    partial.pop("icon_512")
    missing = client.put(
        "/api/branding",
        files={key: value for key, value in partial.items() if key != "icon_512"},
    )
    assert missing.status_code == 422
    assert missing.json()["context"]["errors"][0]["code"] == "logo_missing_icons"

    after = client.get("/api/branding").json()["version"]
    assert after == before
