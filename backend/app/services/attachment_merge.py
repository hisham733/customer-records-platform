from __future__ import annotations

import uuid
from datetime import datetime
from io import BytesIO

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models.attachment import Attachment
from ..models.customer import Customer
from ..models.user import User
from . import app_settings as app_settings_service
from . import audit
from .attachment_paths import build_stored_path, resolve_stored_path
from .attachment_storage import restore_file, stage_file, unlink_file, write_stream
from .attachments import generate_public_token
from .pdf_merge import MergeFailure, MergePart, merge_pdf_parts

MAX_MERGE_FILES = 20
MIN_MERGE_FILES = 2
SUPPORTED_MIMES = {"application/pdf", "image/jpeg", "image/jpg", "image/png"}
DEFAULT_LABEL = "مستند مدمج"


class AttachmentMergeFailure(Exception):
    def __init__(self, code: str, message: str) -> None:
        self.code = code
        self.message = message
        super().__init__(message)


def _label(value: str | None) -> str:
    cleaned = (value or "").strip() or DEFAULT_LABEL
    if len(cleaned) > 100:
        raise AttachmentMergeFailure("label_too_long", "التسمية يجب ألا تتجاوز 100 حرف.")
    return cleaned


def merge_attachments(
    db: Session,
    *,
    customer: Customer,
    attachment_ids: list[uuid.UUID],
    label: str | None,
    actor: User,
    source: audit.AuditSource | None = None,
) -> tuple[Attachment, int, list[uuid.UUID]]:
    unique_ids: list[uuid.UUID] = []
    seen: set[uuid.UUID] = set()
    for attachment_id in attachment_ids:
        if attachment_id not in seen:
            seen.add(attachment_id)
            unique_ids.append(attachment_id)
    if len(unique_ids) < MIN_MERGE_FILES:
        raise AttachmentMergeFailure("too_few_files", "اختر مستندين على الأقل للدمج.")
    if len(unique_ids) > MAX_MERGE_FILES:
        raise AttachmentMergeFailure("too_many_files", "الحد الأقصى 20 مستنداً في المرة الواحدة.")

    rows = list(
        db.execute(select(Attachment).where(Attachment.id.in_(unique_ids))).scalars()
    )
    by_id = {row.id: row for row in rows}
    ordered: list[Attachment] = []
    for attachment_id in unique_ids:
        attachment = by_id.get(attachment_id)
        if attachment is None or attachment.customer_id != customer.id:
            raise AttachmentMergeFailure(
                "attachment_not_found",
                "بعض المستندات المحددة غير موجودة أو لا تخص هذا العميل.",
            )
        if attachment.mime_type.lower() not in SUPPORTED_MIMES:
            raise AttachmentMergeFailure(
                "unsupported_type",
                "دمج المستندات يدعم PDF وJPG وPNG فقط.",
            )
        ordered.append(attachment)

    policy = app_settings_service.get_policy(db)
    if ".pdf" not in policy.allowed_extensions:
        raise AttachmentMergeFailure(
            "pdf_disabled",
            "نوع PDF غير مسموح في إعدادات الملفات الحالية.",
        )

    settings = get_settings()
    parts: list[MergePart] = []
    for attachment in ordered:
        path = resolve_stored_path(settings.attachment_root, attachment.stored_path)
        try:
            data = path.read_bytes()
        except OSError as exc:
            raise AttachmentMergeFailure(
                "attachment_not_found",
                "تعذر العثور على أحد المستندات المحددة.",
            ) from exc
        parts.append(MergePart(data=data, mime_type=attachment.mime_type))

    try:
        merged = merge_pdf_parts(parts, policy.max_file_size_bytes)
    except MergeFailure as exc:
        raise AttachmentMergeFailure(exc.code, exc.message) from exc

    output_label = _label(label)
    attachment_id = uuid.uuid4()
    stored_path = build_stored_path(customer.id, attachment_id, ".pdf")
    destination = resolve_stored_path(settings.attachment_root, stored_path)
    try:
        write_stream(
            BytesIO(merged.data),
            destination,
            policy.max_file_size_bytes,
            settings.upload_chunk_bytes,
        )
    except Exception as exc:
        raise AttachmentMergeFailure(
            "output_too_large",
            "حجم ملف PDF الناتج يتجاوز الحد النشط لحجم الملف.",
        ) from exc

    attachment = Attachment(
        id=attachment_id,
        customer_id=customer.id,
        label=output_label,
        original_filename=f"merged-{datetime.now().strftime('%Y%m%d-%H%M%S')}.pdf",
        stored_path=stored_path,
        mime_type="application/pdf",
        file_size_bytes=len(merged.data),
        public_token=generate_public_token(),
        source_type="merge",
        uploaded_by=actor.id,
    )
    staged_sources: list[tuple] = []
    try:
        for source_attachment in ordered:
            source_path = resolve_stored_path(
                settings.attachment_root, source_attachment.stored_path
            )
            if source_path.exists():
                staged_sources.append((stage_file(source_path), source_path))
        db.add(attachment)
        db.flush()
        for source_attachment in ordered:
            db.delete(source_attachment)
        db.flush()
        audit.record(
            db,
            actor=actor,
            action="attachment.merged",
            entity_type="attachment",
            entity_id=str(attachment.id),
            metadata={
                "customer_id": str(customer.id),
                "source_ids": [str(attachment_id) for attachment_id in unique_ids],
                "output_attachment_id": str(attachment.id),
                "pages": merged.pages,
                "label": output_label,
            },
            source=source,
        )
        db.commit()
    except Exception as exc:
        db.rollback()
        for staged_path, original in staged_sources:
            restore_file(staged_path, original)
        unlink_file(destination)
        raise AttachmentMergeFailure(
            "storage_error",
            "تعذر حفظ ملف PDF المدمج.",
        ) from exc
    for staged_path, _original in staged_sources:
        unlink_file(staged_path)
    db.refresh(attachment)
    return attachment, merged.pages, unique_ids
