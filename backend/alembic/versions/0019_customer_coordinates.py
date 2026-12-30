"""add optional latitude and longitude to customers

Revision ID: 0019
Revises: 0018
Create Date: 2026-12-03
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0019"
down_revision: str | None = "0018"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("customers", sa.Column("latitude", sa.Float(), nullable=True))
    op.add_column("customers", sa.Column("longitude", sa.Float(), nullable=True))


def downgrade() -> None:
    op.drop_column("customers", "longitude")
    op.drop_column("customers", "latitude")
