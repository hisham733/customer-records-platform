from __future__ import annotations

import logging
import os
import uuid
from pathlib import Path
from typing import BinaryIO

from .attachment_paths import staging_path
from .file_types import RejectedFile

logger = logging.getLogger("records.attachments")


def write_stream(
    stream: BinaryIO,
    destination: Path,
    max_bytes: int,
    chunk_size: int,
    *,
    exclusive: bool = False,
) -> int:
    destination.parent.mkdir(parents=True, exist_ok=True)
    temp_path = destination.with_name(f".upload-{uuid.uuid4().hex}.tmp")
    total = 0
    try:
        with temp_path.open("wb") as target:
            while True:
                chunk = stream.read(chunk_size)
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    max_mb = max_bytes // 1_048_576
                    raise RejectedFile(
                        "file_too_large",
                        f"حجم الملف يتجاوز الحد النشط ({max_mb} م.ب).",
                    )
                target.write(chunk)
            target.flush()
            os.fsync(target.fileno())
        if total == 0:
            raise RejectedFile("empty_file", "الملف فارغ.")
        if exclusive:
            try:
                os.link(temp_path, destination)
            except FileExistsError as exc:
                raise RejectedFile(
                    "copy_failed",
                    "The destination already exists; the existing file was not overwritten.",
                ) from exc
            temp_path.unlink(missing_ok=True)
        else:
            temp_path.replace(destination)
        return total
    except Exception:
        temp_path.unlink(missing_ok=True)
        raise


def stage_file(path: Path) -> Path:
    staged = staging_path(path)
    path.replace(staged)
    return staged


def restore_file(staged: Path, original: Path) -> None:
    if staged.exists():
        staged.replace(original)


def unlink_file(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
    except OSError:
        logger.warning(
            "could not unlink attachment file; operator cleanup required",
            extra={"event": "attachment_orphan", "path": str(path)},
        )
