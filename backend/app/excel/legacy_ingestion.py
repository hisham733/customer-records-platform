from __future__ import annotations

from pathlib import Path

from ..config import Settings, get_settings
from ..models.attachment import Attachment
from ..models.customer import Customer
from ..services.app_settings import get_policy
from ..services.attachments import store_imported_file
from ..services.file_types import FilePolicy, RejectedFile, validate_upload
from .headers import descriptive_label


def ingest_legacy_file(
    db,
    *,
    customer: Customer,
    source_path: Path,
    header: str,
    uploader_id,
    settings: Settings | None = None,
    policy: FilePolicy | None = None,
) -> tuple[Attachment | None, tuple[str, str] | None]:
    settings = settings or get_settings()
    policy = policy or get_policy(db)

    if not source_path.exists():
        return None, ("missing_file", "The referenced file does not exist.")
    if source_path.is_dir():
        return None, ("directory_reference", "The reference points to a folder.")

    try:
        size = source_path.stat().st_size
    except OSError:
        return None, ("missing_file", "The referenced file could not be read.")
    if size == 0:
        return None, ("empty_file", "The referenced file is empty.")
    if size > policy.max_file_size_bytes:
        return None, (
            "file_too_large",
            f"حجم الملف يتجاوز الحد النشط ({policy.max_file_size_mb} م.ب).",
        )

    filename = source_path.name
    try:
        with source_path.open("rb") as stream:
            head = stream.read(32)
        validate_upload(filename, head, policy)
        attachment = store_imported_file(
            db,
            customer,
            source_path,
            original_filename=filename,
            label=descriptive_label(header, filename),
            uploader_id=uploader_id,
            settings=settings,
            policy=policy,
        )
    except RejectedFile as exc:
        return None, (exc.code, exc.detail)
    except Exception:
        return None, ("copy_failed", "The document could not be copied into storage.")
    return attachment, None
