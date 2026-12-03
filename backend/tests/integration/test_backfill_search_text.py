from __future__ import annotations

from sqlalchemy import update

from app.models.customer import Customer
from app.tools.backfill_search_text import backfill
from tests.conftest import requires_db

pytestmark = requires_db


def test_backfill_fills_search_text_idempotently(db):
    customer = Customer(
        canonical_house_number="43-6",
        raw_house_number="43 -- 6",
        house_number_sort_key="A000000000043-000006|43-6",
        full_name="أحمد علي",
        block="البلوك 4",
        notes="ملاحظة",
        search_text="",
        extra_fields={},
    )
    db.add(customer)
    db.commit()
    db.execute(update(Customer).values(search_text=""))
    db.commit()
    db.refresh(customer)

    assert backfill(db) == 1
    db.refresh(customer)
    assert "احمد علي" in customer.search_text
    assert "البلوك 4" in customer.search_text
    assert backfill(db) == 0
