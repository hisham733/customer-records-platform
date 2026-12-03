from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class SettingsPublic(BaseModel):
    app_name: str
    app_short_name: str
    allowed_extensions: list[str]
    max_file_size_mb: int
    max_file_size_bytes: int
    version: int
    updated_at: datetime


class SettingsAdmin(SettingsPublic):
    updated_by: uuid.UUID | None
    updated_by_name: str | None


class SettingsUpdate(BaseModel):
    app_name: str
    app_short_name: str
    allowed_extensions: list[str]
    max_file_size_mb: int
