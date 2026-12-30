from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, Request, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..auth.dependencies import require_permission, require_permissions
from ..config import get_settings
from ..database import get_session
from ..models.user import User
from ..schemas.attachments import AttachmentShareRequest, attachment_to_public
from ..schemas.errors import NotFound, ValidationFailure
from ..schemas.merge import AttachmentMergeRequest, AttachmentMergeResult
from ..services import attachment_merge as attachment_merge_service
from ..services import attachments as attachment_service
from ..services import audit
from ..services import customers as customer_service
from ..services.attachment_paths import resolve_stored_path
from ..services.file_types import MAX_FILES_PER_REQUEST

router = APIRouter(prefix="/api", tags=["attachments"])


@router.get("/customers/{customer_id}/attachments")
def list_attachments(
    customer_id: uuid.UUID,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("attachments.view")),
):
    customer_service.get_customer(db, customer_id)
    attachments = attachment_service.list_for_customer(db, customer_id)
    return {
        "items": [attachment_to_public(item).model_dump(mode="json") for item in attachments]
    }


@router.post("/customers/{customer_id}/attachments")
def upload_attachments(
    customer_id: uuid.UUID,
    request: Request,
    files: list[UploadFile] = File(...),
    label: str | None = Form(default=None),
    source_type: str = Form(default="upload"),
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("attachments.upload")),
):
    if not files:
        raise ValidationFailure("At least one file is required")
    if len(files) > MAX_FILES_PER_REQUEST:
        raise ValidationFailure(f"At most {MAX_FILES_PER_REQUEST} files per request")

    customer = customer_service.get_customer(db, customer_id)
    return attachment_service.store_batch(
        db,
        customer,
        files,
        label=label,
        source_type=source_type,
        uploader_id=user.id,
        audit_actor=user,
        audit_source=audit.source_from_request(request),
    )


@router.get("/attachments/{attachment_id}/download")
def download_attachment(
    attachment_id: uuid.UUID,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("attachments.view")),
):
    attachment = attachment_service.get_attachment(db, attachment_id)
    path = resolve_stored_path(get_settings().attachment_root, attachment.stored_path)
    if not path.exists():
        raise NotFound("Attachment file is missing")
    inline = attachment.mime_type.startswith("image/") or attachment.mime_type == "application/pdf"
    return FileResponse(
        path,
        media_type=attachment.mime_type,
        filename=attachment.original_filename,
        content_disposition_type="inline" if inline else "attachment",
        headers={"X-Content-Type-Options": "nosniff"},
    )


@router.post("/attachments/{attachment_id}/shared", status_code=204)
def share_attachment(
    attachment_id: uuid.UUID,
    payload: AttachmentShareRequest,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("attachments.view")),
):
    attachment = attachment_service.get_attachment(db, attachment_id)
    audit.record(
        db,
        actor=user,
        action=(
            "attachment.shared"
            if payload.outcome == "shared"
            else "attachment.share_cancelled"
        ),
        entity_type="attachment",
        entity_id=str(attachment.id),
        metadata={
            "channel": payload.channel,
            "outcome": payload.outcome,
            "filename": attachment.original_filename,
            "size_bytes": attachment.file_size_bytes,
            "mime_type": attachment.mime_type,
            "customer_id": str(attachment.customer_id),
        },
        source=audit.source_from_request(request),
    )
    db.commit()
    return Response(status_code=204)


@router.delete("/attachments/{attachment_id}", status_code=204)
def delete_attachment(
    attachment_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("attachments.delete")),
):
    attachment = attachment_service.get_attachment(db, attachment_id)
    attachment_service.delete_attachment(
        db,
        attachment,
        audit_actor=user,
        audit_source=audit.source_from_request(request),
    )
    return Response(status_code=204)


@router.post("/customers/{customer_id}/attachments/merge", status_code=201)
def merge_attachments(
    customer_id: uuid.UUID,
    payload: AttachmentMergeRequest,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(
        require_permissions(
            "attachments.merge",
            "attachments.view",
            "attachments.upload",
            "attachments.delete",
        )
    ),
):
    customer = customer_service.get_customer(db, customer_id)
    try:
        attachment, pages, source_ids = attachment_merge_service.merge_attachments(
            db,
            customer=customer,
            attachment_ids=payload.attachment_ids,
            label=payload.label,
            actor=user,
            source=audit.source_from_request(request),
        )
    except attachment_merge_service.AttachmentMergeFailure as exc:
        raise ValidationFailure(
            exc.message,
            [{"code": exc.code, "message": exc.message}],
        ) from exc
    return AttachmentMergeResult(
        attachment=attachment_to_public(attachment),
        pages=pages,
        source_ids=source_ids,
    ).model_dump(mode="json")
