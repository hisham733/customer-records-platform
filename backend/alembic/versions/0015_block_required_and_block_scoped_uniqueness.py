"""require a block and make house numbers unique per block

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-02

Changes:
* every customer must have a non-blank block;
* the unique identity becomes (block, canonical house number);
* a block sort key is stored for block-first ordering.

If existing rows violate the new rules (missing block or two rows with the same
block + house), the migration aborts with a report instead of guessing.
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from app.services.blocks import block_sort_key

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _abort_if_block_missing(connection) -> None:
    missing = connection.execute(
        sa.text(
            "SELECT count(*) FROM customers "
            "WHERE block IS NULL OR btrim(block) = ''"
        )
    ).scalar_one()
    if missing:
        raise RuntimeError(
            f"{missing} customer(s) have no block. Fill in every block before upgrading."
        )


def _abort_if_house_duplicated_within_block(connection) -> None:
    duplicates = connection.execute(
        sa.text(
            "SELECT lower(btrim(block)) AS block_key, canonical_house_number, count(*) "
            "FROM customers GROUP BY 1, 2 HAVING count(*) > 1 "
            "ORDER BY block_key, canonical_house_number LIMIT 50"
        )
    ).all()
    if duplicates:
        detail = "\n".join(
            f"  block {row[0]}: {row[1]} ({row[2]} rows)" for row in duplicates
        )
        raise RuntimeError(
            "The block + house number pair is not unique. Merge or fix these "
            f"records before upgrading:\n{detail}"
        )


def upgrade() -> None:
    connection = op.get_bind()
    _abort_if_block_missing(connection)
    _abort_if_house_duplicated_within_block(connection)

    op.add_column(
        "customers", sa.Column("block_sort_key", sa.String(length=200), nullable=True)
    )
    rows = connection.execute(sa.text("SELECT id, block FROM customers")).mappings()
    for row in rows:
        connection.execute(
            sa.text("UPDATE customers SET block_sort_key = :key WHERE id = :id"),
            {"id": row["id"], "key": block_sort_key(row["block"])},
        )
    op.alter_column(
        "customers",
        "block_sort_key",
        existing_type=sa.String(length=200),
        nullable=False,
        server_default=sa.text("''"),
    )
    op.alter_column(
        "customers", "block", existing_type=sa.String(length=100), nullable=False
    )
    op.create_check_constraint(
        "ck_customers_block_not_blank", "customers", sa.text("btrim(block) <> ''")
    )

    op.drop_constraint(
        "uq_customers_canonical_house_number", "customers", type_="unique"
    )
    op.execute(
        "CREATE UNIQUE INDEX ux_customers_block_canonical "
        "ON customers (lower(btrim(block)), canonical_house_number)"
    )
    op.execute(
        "CREATE INDEX ix_customers_block_house "
        "ON customers (block_sort_key, house_number_sort_key)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_customers_block_house")
    op.execute("DROP INDEX IF EXISTS ux_customers_block_canonical")
    op.drop_constraint("ck_customers_block_not_blank", "customers", type_="check")
    op.create_unique_constraint(
        "uq_customers_canonical_house_number", "customers", ["canonical_house_number"]
    )
    op.alter_column(
        "customers", "block", existing_type=sa.String(length=100), nullable=True
    )
    op.drop_column("customers", "block_sort_key")
