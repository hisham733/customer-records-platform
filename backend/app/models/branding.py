from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    LargeBinary,
    SmallInteger,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base

DEFAULT_ACCENT = "#a84a26"


class Branding(Base):
    __tablename__ = "branding"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_branding_singleton"),
        CheckConstraint("version > 0", name="ck_branding_version_positive"),
        CheckConstraint("accent_color ~ '^#[0-9A-Fa-f]{6}$'", name="ck_branding_accent_hex"),
    )

    id: Mapped[int] = mapped_column(SmallInteger, primary_key=True, default=1)
    accent_color: Mapped[str] = mapped_column(
        String(7),
        nullable=False,
        default=DEFAULT_ACCENT,
        server_default=text("'#a84a26'"),
    )
    logo_png: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    icon_180: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    icon_192: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    icon_512: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    icon_maskable_512: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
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


__all__ = ["Branding", "DEFAULT_ACCENT"]
