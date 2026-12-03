"""add phone and location customer columns

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-03

Phone and location move out of ``extra_fields`` into first-class columns.
Normalized search columns back the field-specific search.
"""

from __future__ import annotations

import json
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from app.services.arabic import build_customer_search_text, normalize_arabic
from app.services.phone import InvalidPhone, normalize_phone

revision: str = "0016"
down_revision: str | None = "0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("customers", sa.Column("phone", sa.String(length=20), nullable=True))
    op.add_column("customers", sa.Column("location", sa.String(length=255), nullable=True))
    op.add_column(
        "customers", sa.Column("name_search", sa.String(length=255), nullable=True)
    )
    op.add_column(
        "customers", sa.Column("block_search", sa.String(length=255), nullable=True)
    )
    op.add_column(
        "customers", sa.Column("location_search", sa.String(length=255), nullable=True)
    )

    connection = op.get_bind()
    rows = connection.execute(
        sa.text(
            "SELECT id, full_name, block, canonical_house_number, raw_house_number, "
            "notes, extra_fields FROM customers"
        )
    ).mappings()
    for row in rows:
        extras = dict(row["extra_fields"] or {})
        raw_phone = extras.pop("phone", "")
        raw_location = extras.pop("location", "")
        try:
            phone = normalize_phone(raw_phone)
        except InvalidPhone:
            phone = str(raw_phone or "").strip()[:20]
        location = str(raw_location or "").strip()[:255]
        connection.execute(
            sa.text(
                "UPDATE customers SET phone = :phone, location = :location, "
                "name_search = :name_search, block_search = :block_search, "
                "location_search = :location_search, search_text = :search_text, "
                "extra_fields = CAST(:extra_fields AS jsonb) WHERE id = :id"
            ),
            {
                "id": row["id"],
                "phone": phone,
                "location": location,
                "name_search": normalize_arabic(row["full_name"] or ""),
                "block_search": normalize_arabic(row["block"] or ""),
                "location_search": normalize_arabic(location),
                "search_text": build_customer_search_text(
                    full_name=row["full_name"],
                    block=row["block"],
                    canonical_house_number=row["canonical_house_number"],
                    raw_house_number=row["raw_house_number"],
                    notes=row["notes"],
                    location=location,
                    phone=phone,
                ),
                "extra_fields": json.dumps(extras, ensure_ascii=False),
            },
        )

    for column in ("phone", "location", "name_search", "block_search", "location_search"):
        op.alter_column(
            "customers",
            column,
            existing_type=sa.String(length=255 if column != "phone" else 20),
            nullable=False,
            server_default=sa.text("''"),
        )


def downgrade() -> None:
    op.execute(
        "UPDATE customers SET extra_fields = extra_fields || jsonb_strip_nulls("
        "jsonb_build_object('phone', NULLIF(phone, ''), 'location', NULLIF(location, '')))"
    )
    op.drop_column("customers", "location_search")
    op.drop_column("customers", "block_search")
    op.drop_column("customers", "name_search")
    op.drop_column("customers", "location")
    op.drop_column("customers", "phone")
