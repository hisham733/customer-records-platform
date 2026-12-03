from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from ..models.attachment import Attachment


class AttachmentShareRequest(BaseModel):
    channel: Literal["whatsapp"] = "whatsapp"
    outcome: Literal["shared", "cancelled"] = "shared"


class AttachmentPublic(BaseModel):
    id: uuid.UUID
    customer_id: uuid.UUID
    label: str | None
    original_filename: str
    mime_type: str
    file_size_bytes: int
    source_type: str
    public_token: str
    public_url: str
    uploaded_by: uuid.UUID | None
    uploaded_by_name: str | None
    created_at: datetime


def attachment_to_public(attachment: Attachment) -> AttachmentPublic:
    uploader = getattr(attachment, "uploader", None)
    return AttachmentPublic(
        id=attachment.id,
        customer_id=attachment.customer_id,
        label=attachment.label,
        original_filename=attachment.original_filename,
        mime_type=attachment.mime_type,
        file_size_bytes=attachment.file_size_bytes,
        source_type=attachment.source_type,
        public_token=attachment.public_token,
        public_url=f"/f/{attachment.public_token}",
        uploaded_by=attachment.uploaded_by,
        uploaded_by_name=uploader.full_name if uploader is not None else None,
        created_at=attachment.created_at,
    )
