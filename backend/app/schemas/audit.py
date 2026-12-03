from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel


class AuditActor(BaseModel):
    user_id: uuid.UUID | None
    username: str | None
    full_name: str | None


class AuditEntity(BaseModel):
    type: str | None
    id: str | None


class AuditSource(BaseModel):
    ip: str | None
    user_agent: str | None


class AuditEventPublic(BaseModel):
    id: uuid.UUID
    occurred_at: datetime
    actor: AuditActor | None
    action: str
    entity: AuditEntity | None
    metadata: dict[str, Any]
    source: AuditSource


class AuditEventPage(BaseModel):
    items: list[AuditEventPublic]
    page: int
    page_size: int
    total: int
    pages: int
