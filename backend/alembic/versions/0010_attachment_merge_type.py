"""allow attachment merge source type

Revision ID: 0010
Revises: 0009
Create Date: 2026-11-26
"""

from __future__ import annotations

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.drop_constraint("ck_attachments_source_type", "attachments", type_="check")
    op.create_check_constraint(
        "ck_attachments_source_type",
        "attachments",
        "source_type IN ('upload', 'camera_scan', 'excel_import', 'merge')",
    )


def downgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM attachments WHERE source_type = 'merge') THEN
                RAISE EXCEPTION 'cannot downgrade: merge attachments exist';
            END IF;
        END $$;
        """
    )
    op.drop_constraint("ck_attachments_source_type", "attachments", type_="check")
    op.create_check_constraint(
        "ck_attachments_source_type",
        "attachments",
        "source_type IN ('upload', 'camera_scan', 'excel_import')",
    )
