from __future__ import annotations

import re
import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base

DEFAULT_SCHEDULE_TIME = "02:00"
DEFAULT_RETENTION_SETS = 30
SCHEDULE_PATTERN = re.compile(r"^([01][0-9]|2[0-3]):[0-5][0-9]$")


class BackupSettings(Base):
    __tablename__ = "backup_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_backup_settings_singleton"),
        CheckConstraint("version > 0", name="ck_backup_settings_version_positive"),
        CheckConstraint(
            "retention_sets BETWEEN 1 AND 365",
            name="ck_backup_settings_retention_sets",
        ),
        CheckConstraint(
            "schedule_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'",
            name="ck_backup_settings_schedule_time",
        ),
    )

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    schedule_time: Mapped[str] = mapped_column(
        String(5),
        nullable=False,
        default=DEFAULT_SCHEDULE_TIME,
        server_default=text("'02:00'"),
    )
    retention_sets: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=DEFAULT_RETENTION_SETS,
        server_default=text("30"),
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


__all__ = ["BackupSettings", "DEFAULT_RETENTION_SETS", "DEFAULT_SCHEDULE_TIME"]
