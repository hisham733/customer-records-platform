"""store the canonical house number as the entered value

Revision ID: 0013
Revises: 0012
Create Date: 2026-11-29
"""

from __future__ import annotations

from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE customers
        SET raw_house_number = canonical_house_number
        WHERE raw_house_number IS DISTINCT FROM canonical_house_number
        """
    )


def downgrade() -> None:
    pass
