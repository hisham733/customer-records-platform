"""add a specific issue code for grouped import errors

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-03
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0018"
down_revision: str | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "import_issues", sa.Column("issue_code", sa.String(length=50), nullable=True)
    )
    op.create_index("ix_import_issues_code", "import_issues", ["issue_code"])
    op.execute("UPDATE import_issues SET issue_code = issue_type WHERE issue_code IS NULL")


def downgrade() -> None:
    op.drop_index("ix_import_issues_code", table_name="import_issues")
    op.drop_column("import_issues", "issue_code")
