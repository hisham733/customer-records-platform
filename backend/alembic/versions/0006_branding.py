"""create branding profile

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-25
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "branding",
        sa.Column("id", sa.SmallInteger(), primary_key=True, nullable=False),
        sa.Column(
            "accent_color",
            sa.String(length=7),
            nullable=False,
            server_default=sa.text("'#a84a26'"),
        ),
        sa.Column("logo_png", sa.LargeBinary(), nullable=True),
        sa.Column("icon_180", sa.LargeBinary(), nullable=True),
        sa.Column("icon_192", sa.LargeBinary(), nullable=True),
        sa.Column("icon_512", sa.LargeBinary(), nullable=True),
        sa.Column("icon_maskable_512", sa.LargeBinary(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column(
            "updated_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("id = 1", name="ck_branding_singleton"),
        sa.CheckConstraint("version > 0", name="ck_branding_version_positive"),
        sa.CheckConstraint(
            "accent_color ~ '^#[0-9A-Fa-f]{6}$'", name="ck_branding_accent_hex"
        ),
    )
    op.execute("INSERT INTO branding (id, accent_color, version) VALUES (1, '#a84a26', 1)")


def downgrade() -> None:
    op.drop_table("branding")
