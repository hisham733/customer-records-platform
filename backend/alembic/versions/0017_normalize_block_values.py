"""normalize block values to a number or A/B

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-03

Blocks are either a plain number or the letter A or B. Lowercase a/b is stored
uppercase. Invalid existing blocks abort the migration with a report.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from app.services.blocks import InvalidBlock, block_sort_key, clean_block

revision: str = "0017"
down_revision: str | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    connection = op.get_bind()
    rows = connection.execute(
        sa.text("SELECT id, block FROM customers ORDER BY id")
    ).mappings()
    changes = []
    invalid = []
    for row in rows:
        try:
            cleaned = clean_block(row["block"])
        except InvalidBlock:
            invalid.append(row["block"])
            continue
        if cleaned != row["block"]:
            changes.append((row["id"], cleaned))

    if invalid:
        sample = ", ".join(sorted({str(value) for value in invalid})[:20])
        raise RuntimeError(
            f"Invalid block values must be fixed before upgrading: {sample}"
        )

    for customer_id, cleaned in changes:
        connection.execute(
            sa.text(
                "UPDATE customers SET block = :block, block_sort_key = :sort_key "
                "WHERE id = :id"
            ),
            {"id": customer_id, "block": cleaned, "sort_key": block_sort_key(cleaned)},
        )


def downgrade() -> None:
    pass
