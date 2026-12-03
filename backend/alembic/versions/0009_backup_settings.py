"""backup control settings

Revision ID: 0009
Revises: 0008
Create Date: 2026-11-26
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.create_table(
        "backup_settings",
        sa.Column("id", sa.SmallInteger(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "schedule_time",
            sa.String(length=5),
            nullable=False,
            server_default=sa.text("'02:00'"),
        ),
        sa.Column("retention_sets", sa.Integer(), nullable=False, server_default=sa.text("30")),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("updated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("id = 1", name="ck_backup_settings_singleton"),
        sa.CheckConstraint("version > 0", name="ck_backup_settings_version_positive"),
        sa.CheckConstraint(
            "retention_sets BETWEEN 1 AND 365",
            name="ck_backup_settings_retention_sets",
        ),
        sa.CheckConstraint(
            "schedule_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'",
            name="ck_backup_settings_schedule_time",
        ),
        sa.ForeignKeyConstraint(["updated_by"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )


def downgrade() -> None:
    op.drop_table("backup_settings")
