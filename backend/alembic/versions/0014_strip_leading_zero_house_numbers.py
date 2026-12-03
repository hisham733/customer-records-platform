"""fold leading zeros in numeric house-number segments

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-02

The application now treats ``43-06`` and ``43-6`` as the same identity. This
migration renormalizes existing rows. If two rows would collapse to the same
canonical house number, the migration aborts with a report so the operator can
merge or fix them first; it never guesses which record should win.

Downgrade is intentionally a no-op: the original leading zeros are not stored
anywhere else, so they cannot be restored automatically.
"""

from __future__ import annotations

import re
from collections import defaultdict
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.engine import Connection

from alembic import op
from app.services.arabic import build_customer_search_text

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_NUMERIC_SEGMENT = re.compile(r"^[0-9]+$")


def _strip_numeric_segments(value: str) -> str:
    segments = []
    for segment in value.split("-"):
        if _NUMERIC_SEGMENT.fullmatch(segment):
            segments.append(segment.lstrip("0") or "0")
        else:
            segments.append(segment)
    return "-".join(segments)


def _sort_key(canonical: str) -> str:
    base, separator, remainder = canonical.partition("-")
    sub_unit = remainder.split("-", 1)[0] if separator else ""

    if base.isdigit():
        base_part = f"A{int(base):012d}"
    else:
        base_part = f"B{base.lower()}"

    if not sub_unit:
        sub_part = "-000000"
    elif sub_unit.isdigit():
        sub_part = f"-{int(sub_unit):06d}"
    else:
        sub_part = f"-Z{sub_unit.lower()}"

    return f"{base_part}{sub_part}|{canonical.lower()}"


def _renamed_rows(connection: Connection):
    rows = connection.execute(
        sa.text(
            "SELECT id, canonical_house_number, full_name, block, notes "
            "FROM customers ORDER BY id"
        )
    ).mappings()
    grouped: dict[str, list] = defaultdict(list)
    changes = []
    for row in rows:
        old = row["canonical_house_number"]
        new = _strip_numeric_segments(old)
        grouped[new].append(row["id"])
        if new != old:
            changes.append((row, new))
    return grouped, changes


def upgrade() -> None:
    connection = op.get_bind()
    grouped, changes = _renamed_rows(connection)
    collisions = {key: ids for key, ids in grouped.items() if len(ids) > 1}

    if collisions:
        detail = "\n".join(
            f"  {key}: {len(ids)} rows" for key, ids in sorted(collisions.items())
        )
        raise RuntimeError(
            "House-number normalization would merge duplicate identities.\n"
            f"{detail}\n"
            "Merge or fix these records first, then run the migration again."
        )

    for row, new in changes:
        connection.execute(
            sa.text(
                "UPDATE customers SET "
                "canonical_house_number = :canonical, "
                "raw_house_number = :canonical, "
                "house_number_sort_key = :sort_key, "
                "search_text = :search_text "
                "WHERE id = :id"
            ),
            {
                "id": row["id"],
                "canonical": new,
                "sort_key": _sort_key(new),
                "search_text": build_customer_search_text(
                    full_name=row["full_name"],
                    block=row["block"],
                    canonical_house_number=new,
                    raw_house_number=new,
                    notes=row["notes"],
                ),
            },
        )

    if changes:
        print(f"0014: renormalized {len(changes)} customer house number(s)")


def downgrade() -> None:
    pass
