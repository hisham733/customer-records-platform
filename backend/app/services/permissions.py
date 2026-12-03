from __future__ import annotations

from collections.abc import Iterable

ALL_PERMISSIONS: tuple[str, ...] = (
    "customers.view",
    "customers.create",
    "customers.edit",
    "customers.delete",
    "customers.merge",
    "attachments.view",
    "attachments.upload",
    "attachments.delete",
    "attachments.merge",
    "excel.export",
    "excel.import",
    "settings.manage",
    "audit.view",
    "backup.manage",
    "backup.view",
    "data_quality.view",
)

PERMISSION_ORDER = {permission: index for index, permission in enumerate(ALL_PERMISSIONS)}

VIEW_GRANTS: dict[str, str] = {
    "customers.create": "customers.view",
    "customers.edit": "customers.view",
    "customers.delete": "customers.view",
    "attachments.upload": "attachments.view",
    "attachments.delete": "attachments.view",
    "attachments.merge": "attachments.view",
    "excel.export": "customers.view",
}

KNOWN_ROLES = ("admin", "user")


class UnknownPermission(ValueError):
    pass


class UnknownRole(ValueError):
    pass


def validate_role(role: str) -> str:
    if role not in KNOWN_ROLES:
        raise UnknownRole(f"unknown role: {role}")
    return role


def normalize_permissions(values: Iterable[str] | None) -> list[str]:
    if not values:
        return []
    granted: set[str] = set()
    for value in values:
        if not isinstance(value, str) or value not in PERMISSION_ORDER:
            raise UnknownPermission(f"unknown permission: {value}")
        granted.add(value)
        view = VIEW_GRANTS.get(value)
        if view:
            granted.add(view)
    return sorted(granted, key=PERMISSION_ORDER.__getitem__)


def has_permission(user, permission: str) -> bool:
    if user.role == "admin":
        return True
    return permission in (user.permissions or [])
