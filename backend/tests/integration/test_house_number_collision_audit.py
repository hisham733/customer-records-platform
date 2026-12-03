from __future__ import annotations

from sqlalchemy import select

from app.models.customer import Customer
from app.services.house_number import house_number_sort_key
from app.tools.audit_house_number_collisions import audit
from tests.conftest import requires_db

pytestmark = requires_db


def _customer(canonical: str, name: str = "Resident") -> Customer:
    return Customer(
        canonical_house_number=canonical,
        raw_house_number=canonical,
        block="1",
        block_sort_key="A000000000001|1",
        house_number_sort_key=house_number_sort_key(canonical),
        full_name=name,
    )


def test_audit_reports_rows_that_would_change(db):
    db.add(_customer("043-06"))
    db.commit()

    changes, collisions = audit(db)

    assert changes == [("043-06", "43-6")]
    assert collisions == {}


def test_audit_reports_collisions_without_writing(db):
    db.add_all([_customer("43-6", "One"), _customer("043-06", "Two")])
    db.commit()

    changes, collisions = audit(db)

    assert changes == [("043-06", "43-6")]
    assert collisions == {"43-6": ["43-6", "043-06"]}

    # The audit is read-only: both rows still exist with their original values.
    canonicals = sorted(
        row.canonical_house_number for row in db.execute(select(Customer)).scalars()
    )
    assert canonicals == ["043-06", "43-6"]


def test_audit_ignores_issues_outside_leading_zero_folding(db):
    db.add(_customer("90--1"))
    db.commit()

    changes, collisions = audit(db)

    assert changes == []
    assert collisions == {}

