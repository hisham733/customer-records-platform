from __future__ import annotations

from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_session_factory
from ..models.customer import Customer
from ..models.user import User  # noqa: F401 - registers the users table for FK resolution
from ..services.house_number import strip_numeric_segment_zeros


def audit(db: Session) -> tuple[list[tuple[str, str]], dict[str, list[str]]]:
    """Read-only report of the upcoming leading-zero renormalization.

    This mirrors migration 0014 exactly: it only folds leading zeros in
    all-numeric hyphen segments. It does not trim, collapse hyphen runs, or
    change alphanumeric segments; those are separate data-quality issues.
    Returns ``(changes, collisions)`` where ``changes`` is a list of
    ``(old_canonical, new_canonical)`` and ``collisions`` maps a would-be new
    canonical to the existing canonical values that would merge into it.
    """
    grouped: dict[str, list[str]] = defaultdict(list)
    changes: list[tuple[str, str]] = []
    for customer in db.scalars(select(Customer)):
        old = customer.canonical_house_number
        new = strip_numeric_segment_zeros(old)
        grouped[new].append(old)
        if new != old:
            changes.append((old, new))
    collisions = {key: values for key, values in grouped.items() if len(values) > 1}
    return changes, collisions


def main() -> int:
    with get_session_factory()() as db:
        changes, collisions = audit(db)

    print(f"house numbers that would change: {len(changes)}")
    for old, new in changes[:50]:
        print(f"  {old} -> {new}")
    if len(changes) > 50:
        print(f"  … and {len(changes) - 50} more")

    if collisions:
        print(f"COLLISIONS: {len(collisions)}")
        for new, olds in sorted(collisions.items()):
            print(f"  {new}: {len(olds)} rows ({', '.join(sorted(set(olds)))})")
        print("Merge or fix these records before running the migration.")
        return 1

    print("no collisions")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
