from __future__ import annotations

import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models.customer import Customer
from app.schemas.errors import DuplicateHouseNumber, ValidationFailure
from app.services.customers import create_customer, update_customer
from tests.conftest import requires_db

pytestmark = requires_db


def test_create_stores_the_normalized_house_number(db, admin):
    customer = create_customer(
        db,
        raw_house_number=" 43 -- 6 ",
        full_name="Ali bin Ahmad",
        block="1",
        created_by=admin.id,
    )
    assert customer.raw_house_number == "43-6"
    assert customer.canonical_house_number == "43-6"
    assert customer.house_number_sort_key.startswith("A000000000043")
    assert customer.created_by == admin.id


@pytest.mark.parametrize("variant", ["43-6", "43 - 6", "43--6", "043-06"])
def test_duplicate_variants_are_refused_and_name_the_existing_customer(db, admin, variant):
    create_customer(db, raw_house_number="43 -- 6", full_name="Ali bin Ahmad", block="1")
    with pytest.raises(DuplicateHouseNumber) as excinfo:
        create_customer(db, raw_house_number=variant, full_name="Other Person", block="1")
    assert excinfo.value.context["existing_customer_name"] == "Ali bin Ahmad"


def test_update_to_an_existing_house_number_is_refused(db, admin):
    first = create_customer(db, raw_house_number="40", full_name="First", block="1")
    create_customer(db, raw_house_number="41", full_name="Second", block="1")

    with pytest.raises(DuplicateHouseNumber):
        update_customer(db, first, raw_house_number="41")

    db.refresh(first)
    assert first.canonical_house_number == "40"


@pytest.mark.parametrize("raw", ["", "   ", "---", " - "])
def test_invalid_house_numbers_are_refused(db, raw):
    with pytest.raises(ValidationFailure):
        create_customer(db, raw_house_number=raw, full_name="No Number", block="1")


def test_database_unique_constraint_is_the_final_guard(db, admin):
    db.add(
        Customer(
            canonical_house_number="99",
            raw_house_number="99",
            house_number_sort_key="A000000000099-000000|99",
            full_name="First",
            block="1",
            block_sort_key="A000000000001|1",
        )
    )
    db.commit()

    db.add(
        Customer(
            canonical_house_number="99",
            raw_house_number="99 -- 0",
            house_number_sort_key="A000000000099-000000|99-0",
            full_name="Duplicate",
            block="1",
            block_sort_key="A000000000001|1",
        )
    )
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_duplicate_check_uses_canonical_column(db, admin):
    create_customer(db, raw_house_number="44--6", full_name="Resident", block="1")
    row = db.execute(select(Customer)).scalar_one()
    assert row.canonical_house_number == "44-6"
    assert row.raw_house_number == "44-6"


def test_leading_zero_variants_collapse_to_one_identity(db, admin):
    customer = create_customer(db, raw_house_number="043-06", full_name="Resident", block="1")
    assert customer.canonical_house_number == "43-6"
    assert customer.raw_house_number == "43-6"

    with pytest.raises(DuplicateHouseNumber):
        create_customer(db, raw_house_number="43-6", full_name="Other", block="1")


def test_same_house_in_a_different_block_is_allowed(db, admin):
    first = create_customer(db, raw_house_number="43-6", full_name="First", block="1")
    second = create_customer(db, raw_house_number="43-6", full_name="Second", block="2")

    assert first.canonical_house_number == second.canonical_house_number == "43-6"
    assert first.block == "1"
    assert second.block == "2"


def test_block_uniqueness_ignores_case_and_surrounding_spaces(db, admin):
    create_customer(db, raw_house_number="43-6", full_name="First", block="A")

    with pytest.raises(DuplicateHouseNumber) as excinfo:
        create_customer(db, raw_house_number="43-6", full_name="Second", block=" a ")
    assert excinfo.value.context["existing_block"] == "A"
