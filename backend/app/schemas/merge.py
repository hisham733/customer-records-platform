from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from .attachments import AttachmentPublic
from .customers import CustomerPublic


class CustomerMergeRequest(BaseModel):
    source_id: uuid.UUID
    confirmation: str


class CustomerMergeResult(BaseModel):
    target: CustomerPublic
    source_house_number: str
    moved_attachments: int
    changed_fields: list[str]
    merged_at: datetime


class AttachmentMergeRequest(BaseModel):
    attachment_ids: list[uuid.UUID]
    label: str | None = None


class AttachmentMergeResult(BaseModel):
    attachment: AttachmentPublic
    pages: int
    source_ids: list[uuid.UUID]
