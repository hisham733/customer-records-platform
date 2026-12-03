from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_session_factory
from ..models.customer import Customer
from ..models.user import User  # noqa: F401 - registers the users table for FK resolution
from ..services.arabic import build_customer_search_text, normalize_arabic


def backfill(db: Session) -> int:
    updated = 0
    for customer in db.scalars(select(Customer)):
        expected = build_customer_search_text(
            full_name=customer.full_name,
            block=customer.block,
            canonical_house_number=customer.canonical_house_number,
            raw_house_number=customer.raw_house_number,
            notes=customer.notes,
            location=customer.location,
            phone=customer.phone,
        )
        name_search = normalize_arabic(customer.full_name or "")
        block_search = normalize_arabic(customer.block or "")
        location_search = normalize_arabic(customer.location or "")
        if (
            customer.search_text != expected
            or customer.name_search != name_search
            or customer.block_search != block_search
            or customer.location_search != location_search
        ):
            customer.search_text = expected
            customer.name_search = name_search
            customer.block_search = block_search
            customer.location_search = location_search
            updated += 1
    db.commit()
    return updated


def main() -> int:
    with get_session_factory()() as db:
        updated = backfill(db)
    print(f"search text backfilled for {updated} customers")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
