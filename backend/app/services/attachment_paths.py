from __future__ import annotations

import uuid
from pathlib import Path, PurePath

STAGING_SUFFIX = ".deleting"


class UnsafePath(ValueError):
    pass


def build_stored_path(customer_id: uuid.UUID, attachment_id: uuid.UUID, extension: str) -> str:
    clean_extension = extension if extension.startswith(".") else f".{extension}"
    return f"{customer_id}/{attachment_id}{clean_extension.lower()}"


def resolve_stored_path(root: str | Path, stored_path: str) -> Path:
    root_path = Path(root).resolve()
    target = (root_path / stored_path).resolve()
    try:
        target.relative_to(root_path)
    except ValueError as exc:
        raise UnsafePath(f"path escapes the attachment root: {stored_path}") from exc
    if target == root_path:
        raise UnsafePath("stored path must point to a file")
    return target


def staging_path(path: Path) -> Path:
    return path.with_name(f"{path.name}{STAGING_SUFFIX}")


def safe_original_name(filename: str | None) -> str:
    normalised = (filename or "").replace("\\", "/")
    name = PurePath(normalised).name.strip()
    return name[:255]
