"""customer owner history

Revision ID: 0012
Revises: 0011
Create Date: 2026-11-29
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.create_table(
        "customer_owner_history",
        sa.Column(
            "id",
            sa.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "customer_id",
            sa.UUID(as_uuid=True),
            sa.ForeignKey("customers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("owner_name", sa.String(length=255), nullable=False),
        sa.Column("previous_name", sa.String(length=255), nullable=True),
        sa.Column("action", sa.String(length=20), nullable=False),
        sa.Column(
            "changed_by",
            sa.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "changed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "action IN ('initial', 'changed', 'restored')",
            name="ck_owner_history_action",
        ),
    )
    op.create_index(
        "ix_owner_history_customer_changed",
        "customer_owner_history",
        ["customer_id", "changed_at"],
    )
    op.create_index(
        "ix_owner_history_changed_at",
        "customer_owner_history",
        ["changed_at"],
    )

    op.execute(
        """
        INSERT INTO customer_owner_history
            (customer_id, owner_name, previous_name, action, changed_by, changed_at)
        SELECT id, full_name, NULL, 'initial', created_by, created_at
        FROM customers
        """
    )


def downgrade() -> None:
    op.drop_index("ix_owner_history_changed_at", table_name="customer_owner_history")
    op.drop_index(
        "ix_owner_history_customer_changed", table_name="customer_owner_history"
    )
    op.drop_table("customer_owner_history")
