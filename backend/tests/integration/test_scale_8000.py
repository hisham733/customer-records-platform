from __future__ import annotations

from sqlalchemy import func, select

from app.models.customer import Customer
from app.services.house_number import house_number_sort_key
from tests.conftest import requires_db
from tests.helpers.scale_data import generate_records

pytestmark = requires_db


def test_eight_thousand_records_are_unique_and_naturally_ordered(db, admin):
    records = generate_records(8000)
    assert len(records) == 8000

    for start in range(0, len(records), 1000):
        batch = records[start : start + 1000]
        db.add_all(
            [
                Customer(
                    canonical_house_number=record.canonical_house_number,
                    raw_house_number=record.raw_house_number,
                    house_number_sort_key=house_number_sort_key(record.canonical_house_number),
                    full_name=record.full_name,
                    block="1",
                    created_by=admin.id,
                )
                for record in batch
            ]
        )
        db.commit()

    total, distinct = db.execute(
        select(func.count(Customer.id), func.count(func.distinct(Customer.canonical_house_number)))
    ).one()
    assert total == 8000
    assert distinct == 8000

    ordered = list(
        db.execute(
            select(Customer.canonical_house_number).order_by(Customer.house_number_sort_key)
        ).scalars()
    )
    assert ordered == [record.canonical_house_number for record in records]

    stored = {
        canonical: raw
        for canonical, raw in db.execute(
            select(Customer.canonical_house_number, Customer.raw_house_number)
        )
    }
    for record in records:
        assert stored[record.canonical_house_number] == record.raw_house_number
