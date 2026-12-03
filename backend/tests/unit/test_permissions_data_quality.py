from __future__ import annotations

from types import SimpleNamespace

from app.services.permissions import ALL_PERMISSIONS, has_permission, normalize_permissions


def test_data_quality_permission_is_admin_only():
    assert "data_quality.view" in ALL_PERMISSIONS
    assert has_permission(SimpleNamespace(role="admin", permissions=[]), "data_quality.view")
    assert not has_permission(SimpleNamespace(role="user", permissions=[]), "data_quality.view")
    assert normalize_permissions(["data_quality.view"]) == ["data_quality.view"]
