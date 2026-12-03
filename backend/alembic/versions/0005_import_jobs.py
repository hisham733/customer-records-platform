"""create import jobs and issues

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-23
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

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


def upgrade() -> None:
    op.create_table(
        "import_jobs",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("filename", sa.String(length=255), nullable=False),
        sa.Column("stored_path", sa.Text(), nullable=False),
        sa.Column(
            "status", sa.String(length=20), nullable=False, server_default=sa.text("'queued'")
        ),
        sa.Column("total_rows", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("processed_rows", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("updated_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "files_ingested_count", sa.Integer(), nullable=False, server_default=sa.text("0")
        ),
        sa.Column("issues_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "status IN ('queued', 'running', 'completed', 'failed')",
            name="ck_import_jobs_status",
        ),
        sa.CheckConstraint("total_rows >= 0", name="ck_import_jobs_total_rows"),
        sa.CheckConstraint("processed_rows >= 0", name="ck_import_jobs_processed_rows"),
        sa.CheckConstraint("processed_rows <= total_rows", name="ck_import_jobs_progress"),
        sa.CheckConstraint("created_count >= 0", name="ck_import_jobs_created_count"),
        sa.CheckConstraint("updated_count >= 0", name="ck_import_jobs_updated_count"),
        sa.CheckConstraint("files_ingested_count >= 0", name="ck_import_jobs_files_count"),
        sa.CheckConstraint("issues_count >= 0", name="ck_import_jobs_issues_count"),
        sa.UniqueConstraint("stored_path", name="uq_import_jobs_stored_path"),
    )
    op.create_index("ix_import_jobs_created_at", "import_jobs", ["created_at"])
    op.execute(
        "CREATE UNIQUE INDEX ux_import_jobs_active ON import_jobs ((1)) "
        "WHERE status IN ('queued', 'running')"
    )

    op.create_table(
        "import_issues",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "job_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("import_jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("row_number", sa.Integer(), nullable=False),
        sa.Column("house_number", sa.String(length=100), nullable=True),
        sa.Column("issue_type", sa.String(length=40), nullable=False),
        sa.Column("value", sa.Text(), nullable=True),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("row_number >= 1", name="ck_import_issues_row_number"),
        sa.CheckConstraint(
            "issue_type IN (" + ", ".join(f"'{value}'" for value in ISSUE_TYPES) + ")",
            name="ck_import_issues_type",
        ),
    )
    op.create_index("ix_import_issues_job_row", "import_issues", ["job_id", "row_number"])

    op.drop_constraint("ck_attachments_source_type", "attachments", type_="check")
    op.create_check_constraint(
        "ck_attachments_source_type",
        "attachments",
        "source_type IN ('upload', 'camera_scan', 'excel_import')",
    )


def downgrade() -> None:
    op.execute("UPDATE attachments SET source_type = 'upload' WHERE source_type = 'excel_import'")
    op.drop_constraint("ck_attachments_source_type", "attachments", type_="check")
    op.create_check_constraint(
        "ck_attachments_source_type",
        "attachments",
        "source_type IN ('upload', 'camera_scan')",
    )

    op.drop_index("ix_import_issues_job_row", table_name="import_issues")
    op.drop_table("import_issues")
    op.drop_index("ux_import_jobs_active", table_name="import_jobs")
    op.drop_index("ix_import_jobs_created_at", table_name="import_jobs")
    op.drop_table("import_jobs")
