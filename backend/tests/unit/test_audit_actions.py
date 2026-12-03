from __future__ import annotations

from app.services.audit import ACTIONS


def test_action_catalog_covers_settings_and_every_change_family():
    expected = {
        "auth.login_succeeded",
        "auth.login_failed",
        "auth.password_changed",
        "customer.created",
        "customer.updated",
        "customer.deleted",
        "customer.merged",
        "customer.owner_changed",
        "attachment.uploaded",
        "attachment.deleted",
        "attachment.merged",
        "attachment.shared",
        "attachment.share_cancelled",
        "import.started",
        "import.completed",
        "import.failed",
        "user.created",
        "user.updated",
        "user.deleted",
        "user.password_reset",
        "branding.updated",
        "branding.reset",
        "settings.updated",
        "backup.settings_updated",
        "backup.restored",
    }
    assert set(ACTIONS) == expected
    assert "customer.read" not in ACTIONS
    assert "attachment.viewed" not in ACTIONS
