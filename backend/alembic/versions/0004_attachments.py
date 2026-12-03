"""create attachments

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-23
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "attachments",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "customer_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("customers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("label", sa.String(length=100), nullable=True),
        sa.Column("original_filename", sa.String(length=255), nullable=False),
        sa.Column("stored_path", sa.Text(), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("public_token", sa.String(length=64), nullable=False),
        sa.Column("source_type", sa.String(length=20), nullable=False),
        sa.Column(
            "uploaded_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("file_size_bytes > 0", name="ck_attachments_size_positive"),
        sa.CheckConstraint(
            "file_size_bytes <= 31457280", name="ck_attachments_size_limit"
        ),
        sa.CheckConstraint(
            "source_type IN ('upload', 'camera_scan')", name="ck_attachments_source_type"
        ),
        sa.UniqueConstraint("stored_path", name="uq_attachments_stored_path"),
        sa.UniqueConstraint("public_token", name="uq_attachments_public_token"),
    )
    op.create_index(
        "ix_attachments_customer_created", "attachments", ["customer_id", "created_at"]
    )
    op.create_index("ix_attachments_stored_path", "attachments", ["stored_path"], unique=True)
    op.create_index("ix_attachments_public_token", "attachments", ["public_token"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_attachments_public_token", table_name="attachments")
    op.drop_index("ix_attachments_stored_path", table_name="attachments")
    op.drop_index("ix_attachments_customer_created", table_name="attachments")
    op.drop_table("attachments")
