from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.schemas.errors import Forbidden
from app.services.permissions import (
    ALL_PERMISSIONS,
    UnknownPermission,
    has_permission,
    normalize_permissions,
    validate_role,
)


def test_empty_permissions_stay_empty():
    assert normalize_permissions(None) == []
    assert normalize_permissions([]) == []


def test_unknown_permission_is_rejected():
    with pytest.raises(UnknownPermission):
        normalize_permissions(["customers.view", "customers.teleport"])


def test_duplicates_are_removed_and_order_is_canonical():
    result = normalize_permissions(
        ["customers.view", "customers.view", "attachments.view"]
    )
    assert result == ["customers.view", "attachments.view"]
    assert result == [p for p in ALL_PERMISSIONS if p in result]


@pytest.mark.parametrize(
    ("flag", "view"),
    [
        ("customers.create", "customers.view"),
        ("customers.edit", "customers.view"),
        ("customers.delete", "customers.view"),
        ("attachments.upload", "attachments.view"),
        ("attachments.delete", "attachments.view"),
        ("excel.export", "customers.view"),
    ],
)
def test_action_grants_add_the_view_permission(flag, view):
    result = normalize_permissions([flag])
    assert view in result
    assert result.index(view) < result.index(flag)


def test_excel_import_does_not_add_a_view_permission():
    assert normalize_permissions(["excel.import"]) == ["excel.import"]


def test_unknown_role_is_rejected():
    with pytest.raises(ValueError):
        validate_role("superuser")


def test_admin_holds_every_permission():
    admin = SimpleNamespace(role="admin", permissions=[])
    for permission in ALL_PERMISSIONS:
        assert has_permission(admin, permission)


def test_standard_user_is_limited_to_grants():
    user = SimpleNamespace(role="user", permissions=["customers.view"])
    assert has_permission(user, "customers.view")
    assert not has_permission(user, "customers.edit")


def test_require_permission_names_the_missing_flag():
    from app.auth.dependencies import require_permission

    dependency = require_permission("customers.edit")
    user = SimpleNamespace(role="user", permissions=["customers.view"], must_change_password=False)
    with pytest.raises(Forbidden) as excinfo:
        dependency(user=user)
    assert excinfo.value.context["missing_permission"] == "customers.edit"
