from __future__ import annotations

from types import SimpleNamespace

from app.services.permissions import ALL_PERMISSIONS, has_permission, normalize_permissions


def test_backup_permissions_are_admin_only_by_default():
    assert "backup.manage" in ALL_PERMISSIONS
    assert "backup.view" in ALL_PERMISSIONS
    user = SimpleNamespace(role="user", permissions=[])
    assert not has_permission(user, "backup.manage")
    assert not has_permission(user, "backup.view")


def test_admin_holds_backup_permissions():
    admin = SimpleNamespace(role="admin", permissions=[])
    assert has_permission(admin, "backup.manage")
    assert has_permission(admin, "backup.view")


def test_backup_permissions_validate_and_normalize():
    assert normalize_permissions(["backup.view", "backup.manage"]) == [
        "backup.manage",
        "backup.view",
    ]
