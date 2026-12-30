from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database import Base

ISSUE_TYPES = (
    "invalid_row",
    "duplicate_row",
    "missing_file",
    "unmapped_path",
    "unsafe_path",
    "directory_reference",
    "file_too_large",
    "file_type_not_allowed",
    "empty_file",
    "duplicate_file",
    "copy_failed",
)


class ImportIssue(Base):
    __tablename__ = "import_issues"
    __table_args__ = (
        CheckConstraint("row_number >= 1", name="ck_import_issues_row_number"),
        CheckConstraint(
            "issue_type IN ("
            + ", ".join(f"'{value}'" for value in ISSUE_TYPES)
            + ")",
            name="ck_import_issues_type",
        ),
        Index("ix_import_issues_job_row", "job_id", "row_number"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    job_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("import_jobs.id", ondelete="CASCADE"),
        nullable=False,
    )
    row_number: Mapped[int] = mapped_column(Integer, nullable=False)
    house_number: Mapped[str | None] = mapped_column(String(100), nullable=True)
    block: Mapped[str | None] = mapped_column(String(100), nullable=True)
    issue_type: Mapped[str] = mapped_column(String(40), nullable=False)
    issue_code: Mapped[str | None] = mapped_column(String(50), nullable=True)
    value: Mapped[str | None] = mapped_column(Text, nullable=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    job = relationship("ImportJob", back_populates="issues")


__all__ = ["ImportIssue", "ISSUE_TYPES"]
