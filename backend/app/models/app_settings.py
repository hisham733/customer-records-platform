from __future__ import annotations

import json
import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base
from ..services.file_types import BASE_EXTENSIONS, MAX_FILE_SIZE

DEFAULT_APP_NAME = "سجل العملاء"
DEFAULT_APP_SHORT_NAME = "السجل"
DEFAULT_ALLOWED_EXTENSIONS = list(BASE_EXTENSIONS)
DEFAULT_ALLOWED_EXTENSIONS_JSON = json.dumps(DEFAULT_ALLOWED_EXTENSIONS)


class AppSettings(Base):
    __tablename__ = "app_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_app_settings_singleton"),
        CheckConstraint("version > 0", name="ck_app_settings_version_positive"),
        CheckConstraint(
            "max_file_size_bytes BETWEEN 1048576 AND 31457280",
            name="ck_app_settings_max_file_size",
        ),
        CheckConstraint(
            "jsonb_typeof(allowed_extensions) = 'array'",
            name="ck_app_settings_extensions_array",
        ),
    )

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    app_name: Mapped[str] = mapped_column(
        String(60),
        nullable=False,
        default=DEFAULT_APP_NAME,
        server_default=text(f"'{DEFAULT_APP_NAME}'"),
    )
    app_short_name: Mapped[str] = mapped_column(
        String(15),
        nullable=False,
        default=DEFAULT_APP_SHORT_NAME,
        server_default=text(f"'{DEFAULT_APP_SHORT_NAME}'"),
    )
    allowed_extensions: Mapped[list[str]] = mapped_column(
        JSONB,
        nullable=False,
        default=DEFAULT_ALLOWED_EXTENSIONS,
        server_default=text(f"'{DEFAULT_ALLOWED_EXTENSIONS_JSON}'::jsonb"),
    )
    max_file_size_bytes: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=MAX_FILE_SIZE,
        server_default=text(str(MAX_FILE_SIZE)),
    )
    version: Mapped[int] = mapped_column(
        Integer, nullable=False, default=1, server_default=text("1")
    )
    updated_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


__all__ = [
    "AppSettings",
    "DEFAULT_ALLOWED_EXTENSIONS",
    "DEFAULT_APP_NAME",
    "DEFAULT_APP_SHORT_NAME",
]
