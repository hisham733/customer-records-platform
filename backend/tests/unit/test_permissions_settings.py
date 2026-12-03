from __future__ import annotations

from types import SimpleNamespace

from app.services.permissions import ALL_PERMISSIONS, has_permission, normalize_permissions


def test_settings_and_audit_permissions_exist_and_are_not_implicit():
    assert "settings.manage" in ALL_PERMISSIONS
    assert "audit.view" in ALL_PERMISSIONS
    user = SimpleNamespace(role="user", permissions=[])
    assert not has_permission(user, "settings.manage")
    assert not has_permission(user, "audit.view")


def test_admin_holds_settings_and_audit_permissions():
    admin = SimpleNamespace(role="admin", permissions=[])
    assert has_permission(admin, "settings.manage")
    assert has_permission(admin, "audit.view")


def test_normalize_permissions_keeps_the_new_flags():
    normalized = normalize_permissions(["settings.manage", "audit.view"])
    assert normalized == ["settings.manage", "audit.view"]
