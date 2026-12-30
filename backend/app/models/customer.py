from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    String,
    Text,
    event,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


class Customer(Base):
    __tablename__ = "customers"
    __table_args__ = (
        Index("ix_customers_house_number_sort_key", "house_number_sort_key"),
        Index("ix_customers_block_house", "block_sort_key", "house_number_sort_key"),
        Index(
            "ux_customers_block_canonical",
            text("lower(btrim(block))"),
            "canonical_house_number",
            unique=True,
        ),
        CheckConstraint("btrim(block) <> ''", name="ck_customers_block_not_blank"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    canonical_house_number: Mapped[str] = mapped_column(String(100), nullable=False)
    raw_house_number: Mapped[str] = mapped_column(String(100), nullable=False)
    house_number_sort_key: Mapped[str] = mapped_column(String(200), nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    block: Mapped[str] = mapped_column(String(100), nullable=False)
    block_sort_key: Mapped[str] = mapped_column(
        String(200), nullable=False, default="", server_default=text("''")
    )
    phone: Mapped[str] = mapped_column(
        String(20), nullable=False, default="", server_default=text("''")
    )
    location: Mapped[str] = mapped_column(
        String(255), nullable=False, default="", server_default=text("''")
    )
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    name_search: Mapped[str] = mapped_column(
        String(255), nullable=False, default="", server_default=text("''")
    )
    block_search: Mapped[str] = mapped_column(
        String(255), nullable=False, default="", server_default=text("''")
    )
    location_search: Mapped[str] = mapped_column(
        String(255), nullable=False, default="", server_default=text("''")
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    search_text: Mapped[str] = mapped_column(
        Text, nullable=False, default="", server_default=text("''")
    )
    extra_fields: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'::jsonb")
    )
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )


__all__ = ["Customer"]


@event.listens_for(Customer, "before_insert")
@event.listens_for(Customer, "before_update")
def _set_customer_search_text(mapper, connection, target: Customer) -> None:
    from ..services.arabic import build_customer_search_text, normalize_arabic
    from ..services.blocks import block_sort_key

    target.block_sort_key = block_sort_key(target.block or "")
    target.name_search = normalize_arabic(target.full_name or "")
    target.block_search = normalize_arabic(target.block or "")
    target.location_search = normalize_arabic(target.location or "")
    target.search_text = build_customer_search_text(
        full_name=target.full_name,
        block=target.block,
        canonical_house_number=target.canonical_house_number,
        raw_house_number=target.raw_house_number,
        notes=target.notes,
        location=target.location,
        phone=target.phone,
    )
