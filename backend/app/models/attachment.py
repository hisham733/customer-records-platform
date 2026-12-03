from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from ..database import Base
from .user import User


class Attachment(Base):
    __tablename__ = "attachments"
    __table_args__ = (
        CheckConstraint("file_size_bytes > 0", name="ck_attachments_size_positive"),
        CheckConstraint(
            "file_size_bytes <= 31457280", name="ck_attachments_size_limit"
        ),
        CheckConstraint(
            "source_type IN ('upload', 'camera_scan', 'excel_import', 'merge')",
            name="ck_attachments_source_type",
        ),
        Index("ix_attachments_customer_created", "customer_id", "created_at"),
        Index("ix_attachments_stored_path", "stored_path", unique=True),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    customer_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("customers.id", ondelete="CASCADE"),
        nullable=False,
    )
    label: Mapped[str | None] = mapped_column(String(100), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_path: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    public_token: Mapped[str] = mapped_column(String(64), nullable=False, unique=True, index=True)
    source_type: Mapped[str] = mapped_column(String(20), nullable=False)
    uploaded_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    uploader: Mapped[User | None] = relationship("User", foreign_keys=[uploaded_by], lazy="joined")


__all__ = ["Attachment"]
