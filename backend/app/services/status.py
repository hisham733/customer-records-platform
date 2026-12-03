from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import text

from ..config import Settings, get_settings
from ..database import get_engine
from . import storage


def _part(state: str, detail: str | None = None, **extra: Any) -> dict[str, Any]:
    part: dict[str, Any] = {"state": state, "detail": detail}
    part.update(extra)
    return part


def _database_part() -> dict[str, Any]:
    try:
        with get_engine().connect() as connection:
            connection.execute(text("SELECT 1"))
        return _part("running")
    except Exception:
        return _part("failed", "database is not reachable")


def collect_status(settings: Settings | None = None) -> dict[str, Any]:
    settings = settings or get_settings()

    parts: dict[str, Any] = {"backend": _part("running"), "database": _database_part()}

    attach = storage.check_attachment_area(settings)
    parts["attach_store"] = _part(
        "running" if attach.ok else "failed", attach.detail, path=attach.path
    )

    legacy = storage.check_legacy_area(settings)
    parts["legacy_import"] = _part(
        "running" if legacy.ok else "failed", legacy.detail, path=legacy.path
    )

    disk_free = storage.disk_free_bytes(settings.attachment_root) if attach.ok else None

    return {
        "version": settings.app_version,
        "server_time": datetime.now().astimezone().isoformat(),
        "parts": parts,
        "disk_free_bytes": disk_free,
        "offline_ok": True,
    }


def overall_failed(status: dict[str, Any]) -> bool:
    return any(part.get("state") == "failed" for part in status["parts"].values())
