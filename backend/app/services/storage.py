from __future__ import annotations

import os
import tempfile
from dataclasses import dataclass
from pathlib import Path

from ..config import Settings, get_settings


class StorageValidationError(RuntimeError):
    def __init__(self, issues: list[str]) -> None:
        self.issues = issues
        super().__init__("; ".join(issues))


@dataclass(frozen=True)
class AreaCheck:
    name: str
    path: str
    ok: bool
    detail: str | None = None


def _is_writable(path: Path) -> bool:
    if not os.access(path, os.W_OK):
        return False
    try:
        with tempfile.NamedTemporaryFile(dir=path, prefix=".preflight-", delete=True):
            pass
    except OSError:
        return False
    return True


def check_attachment_area(settings: Settings | None = None) -> AreaCheck:
    settings = settings or get_settings()
    path = Path(settings.attachment_root)
    if not path.exists() or not path.is_dir():
        return AreaCheck("attach_store", str(path), False, "attachment area is missing")
    if not _is_writable(path):
        return AreaCheck("attach_store", str(path), False, "attachment area is not writable")
    return AreaCheck("attach_store", str(path), True)


def check_legacy_area(settings: Settings | None = None) -> AreaCheck:
    settings = settings or get_settings()
    path = Path(settings.legacy_import_root)
    if not path.exists() or not path.is_dir():
        return AreaCheck("legacy_import", str(path), False, "legacy-import area is missing")
    if not os.access(path, os.R_OK):
        return AreaCheck("legacy_import", str(path), False, "legacy-import area is not readable")
    return AreaCheck("legacy_import", str(path), True)


def check_import_staging_area(settings: Settings | None = None) -> AreaCheck:
    settings = settings or get_settings()
    path = Path(settings.import_staging_root)
    if not path.exists() or not path.is_dir():
        return AreaCheck("import_staging", str(path), False, "import staging area is missing")
    if not _is_writable(path):
        return AreaCheck("import_staging", str(path), False, "import staging area is not writable")
    return AreaCheck("import_staging", str(path), True)


def check_storage(settings: Settings | None = None) -> list[AreaCheck]:
    return [check_attachment_area(settings), check_legacy_area(settings)]


def validate_storage(settings: Settings | None = None) -> list[AreaCheck]:
    checks = check_storage(settings)
    issues = [
        f"{check.name}: {check.detail} ({check.path})" for check in checks if not check.ok
    ]
    if issues:
        raise StorageValidationError(issues)
    return checks


def disk_free_bytes(path: str | os.PathLike[str]) -> int | None:
    try:
        usage = os.statvfs(Path(path)) if hasattr(os, "statvfs") else None
    except OSError:
        usage = None
    if usage is not None:
        return usage.f_bavail * usage.f_frsize
    try:
        import shutil

        return shutil.disk_usage(Path(path)).free
    except OSError:
        return None
