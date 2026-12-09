from __future__ import annotations

import logging
import secrets
import uuid
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import Settings, get_settings
from ..models.attachment import Attachment
from ..models.customer import Customer
from ..schemas.attachments import attachment_to_public
from ..schemas.errors import NotFound, ValidationFailure
from . import app_settings as app_settings_service
from . import audit
from .attachment_paths import build_stored_path, resolve_stored_path
from .attachment_storage import restore_file, stage_file, unlink_file, write_stream
from .file_types import (
    FilePolicy,
    RejectedFile,
    clean_original_filename,
    extension_for,
    validate_upload,
)

logger = logging.getLogger("records.attachments")

VALID_SOURCES = ("upload", "camera_scan", "excel_import")


def generate_public_token() -> str:
    return secrets.token_urlsafe(32)


def _normalise_label(label: str | None) -> str | None:
    if label is None:
        return None
    cleaned = label.strip()
    if not cleaned:
        return None
    if len(cleaned) > 100:
        raise ValidationFailure(
            "label must be at most 100 characters", [{"loc": ["body", "label"]}]
        )
    return cleaned


def _validate_source(source_type: str) -> str:
    if source_type not in VALID_SOURCES:
        raise ValidationFailure(
            "source_type must be 'upload' or 'camera_scan'",
            [{"loc": ["form", "source_type"]}],
        )
    return source_type


def store_one(
    db: Session,
    customer: Customer,
    upload: UploadFile,
    *,
    label: str | None,
    source_type: str,
    uploader_id,
    settings: Settings | None = None,
    policy: FilePolicy | None = None,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> Attachment:
    settings = settings or get_settings()
    policy = policy or app_settings_service.get_policy(db)
    filename = upload.filename or ""
    extension_for(filename, policy)
    head = upload.file.read(32)
    upload.file.seek(0)
    file_type = validate_upload(filename, head, policy)

    attachment_id = uuid.uuid4()
    stored_path = build_stored_path(customer.id, attachment_id, file_type.extension)
    destination = resolve_stored_path(settings.attachment_root, stored_path)

    size = write_stream(
        upload.file, destination, policy.max_file_size_bytes, settings.upload_chunk_bytes
    )

    token = generate_public_token()
    attachment = Attachment(
        id=attachment_id,
        customer_id=customer.id,
        label=label,
        original_filename=clean_original_filename(filename, file_type.extension),
        stored_path=stored_path,
        mime_type=file_type.mime_type,
        file_size_bytes=size,
        public_token=token,
        source_type=source_type,
        uploaded_by=uploader_id,
    )
    db.add(attachment)
    try:
        db.flush()
        if audit_actor is not None:
            audit.record(
                db,
                actor=audit_actor,
                action="attachment.uploaded",
                entity_type="attachment",
                entity_id=str(attachment.id),
                metadata={
                    "filename": attachment.original_filename,
                    "size_bytes": attachment.file_size_bytes,
                    "mime_type": attachment.mime_type,
                    "customer_id": str(customer.id),
                },
                source=audit_source,
            )
        db.commit()
    except Exception as exc:
        db.rollback()
        unlink_file(destination)
        logger.exception("attachment row insert failed", extra={"event": "attachment_store_failed"})
        raise RejectedFile("storage_error", "The document could not be saved") from exc
    db.refresh(attachment)
    return attachment


def store_batch(
    db: Session,
    customer: Customer,
    files: list[UploadFile],
    *,
    label: str | None,
    source_type: str,
    uploader_id,
    settings: Settings | None = None,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> dict:
    settings = settings or get_settings()
    policy = app_settings_service.get_policy(db)
    cleaned_label = _normalise_label(label)
    source = _validate_source(source_type)
    results: list[dict] = []
    stored_count = 0
    rejected_count = 0

    for upload in files:
        filename = upload.filename or "file"
        try:
            attachment = store_one(
                db,
                customer,
                upload,
                label=cleaned_label,
                source_type=source,
                uploader_id=uploader_id,
                settings=settings,
                policy=policy,
                audit_actor=audit_actor,
                audit_source=audit_source,
            )
            stored_count += 1
            results.append(
                {
                    "filename": filename,
                    "status": "stored",
                    "attachment": attachment_to_public(attachment).model_dump(mode="json"),
                }
            )
        except RejectedFile as exc:
            rejected_count += 1
            results.append(
                {
                    "filename": filename,
                    "status": "rejected",
                    "code": exc.code,
                    "detail": exc.detail,
                }
            )
        finally:
            upload.file.close()

    return {
        "stored_count": stored_count,
        "rejected_count": rejected_count,
        "results": results,
    }


def store_imported_file(
    db: Session,
    customer: Customer,
    source_path: Path,
    *,
    original_filename: str,
    label: str | None,
    uploader_id,
    settings: Settings | None = None,
    policy: FilePolicy | None = None,
) -> Attachment:
    settings = settings or get_settings()
    policy = policy or app_settings_service.get_policy(db)
    extension_for(original_filename, policy)
    with source_path.open("rb") as stream:
        head = stream.read(32)
        stream.seek(0)
        file_type = validate_upload(original_filename, head, policy)
        attachment_id = uuid.uuid4()
        stored_path = build_stored_path(customer.id, attachment_id, file_type.extension)
        destination = resolve_stored_path(settings.attachment_root, stored_path)
        size = write_stream(
            stream,
            destination,
            policy.max_file_size_bytes,
            settings.upload_chunk_bytes,
            exclusive=True,
        )

    attachment = Attachment(
        id=attachment_id,
        customer_id=customer.id,
        label=label,
        original_filename=clean_original_filename(original_filename, file_type.extension),
        stored_path=stored_path,
        mime_type=file_type.mime_type,
        file_size_bytes=size,
        public_token=generate_public_token(),
        source_type="excel_import",
        uploaded_by=uploader_id,
    )
    db.add(attachment)
    try:
        db.flush()
    except Exception as exc:
        unlink_file(destination)
        raise RejectedFile("copy_failed", "The document could not be saved.") from exc
    return attachment


def list_for_customer(db: Session, customer_id) -> list[Attachment]:
    return list(
        db.execute(
            select(Attachment)
            .where(Attachment.customer_id == customer_id)
            .order_by(Attachment.created_at.desc())
        ).scalars()
    )


def get_attachment(db: Session, attachment_id) -> Attachment:
    attachment = db.get(Attachment, attachment_id)
    if attachment is None:
        raise NotFound("Attachment not found")
    return attachment


def get_by_token(db: Session, token: str) -> Attachment | None:
    return db.execute(
        select(Attachment).where(Attachment.public_token == token)
    ).scalar_one_or_none()


def delete_attachment(
    db: Session,
    attachment: Attachment,
    settings: Settings | None = None,
    *,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> None:
    settings = settings or get_settings()
    path = resolve_stored_path(settings.attachment_root, attachment.stored_path)
    staged = stage_file(path) if path.exists() else None
    try:
        db.delete(attachment)
        db.flush()
        if audit_actor is not None:
            audit.record(
                db,
                actor=audit_actor,
                action="attachment.deleted",
                entity_type="attachment",
                entity_id=str(attachment.id),
                metadata={
                    "filename": attachment.original_filename,
                    "customer_id": str(attachment.customer_id),
                },
                source=audit_source,
            )
        db.commit()
    except Exception:
        db.rollback()
        if staged is not None:
            restore_file(staged, path)
        raise
    if staged is not None:
        unlink_file(staged)
