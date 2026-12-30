from __future__ import annotations

import pytest

from app.services.house_number import (
    InvalidHouseNumber,
    house_number_sort_key,
    normalize_house_number,
    validate_house_number,
)


@pytest.mark.parametrize(
    ("raw", "canonical"),
    [
        ("43 -- 6", "43-6"),
        ("43-6", "43-6"),
        ("43 - 6", "43-6"),
        ("43 6", "43-6"),
        ("43- 6", "43-6"),
        ("43 -6", "43-6"),
        ("44--6", "44-6"),
        ("44---6", "44-6"),
        ("90- -1", "90-1"),
        ("128- -3", "128-3"),
        ("4 - - 1", "4-1"),
        ("  41  ", "41"),
        ("41\t-\t2", "41-2"),
        ("A-1", "A-1"),
        ("43-06", "43-6"),
        ("043-06", "43-6"),
        ("43 06", "43-6"),
        ("00-1", "0-1"),
        ("0-0", "0-0"),
        ("A-06", "A-6"),
        ("04A", "04A"),
        ("43-0", "43-0"),
        ("000", "0"),
    ],
)
def test_normalization_table(raw, canonical):
    assert normalize_house_number(raw) == canonical


def test_validation_accepts_numeric_values():
    assert validate_house_number("43 -- 6") == "43-6"
    assert validate_house_number("043-06") == "43-6"
    assert validate_house_number("90- -1") == "90-1"
    assert validate_house_number("128- -3") == "128-3"


@pytest.mark.parametrize("raw", ["A-1", "04A", "43A", "43-6/A", "٤٣-٦"])
def test_non_numeric_house_numbers_are_rejected(raw):
    with pytest.raises(InvalidHouseNumber):
        validate_house_number(raw)


@pytest.mark.parametrize("raw", ["", "   ", "---", " - ", "-"])
def test_empty_and_hyphen_only_values_are_rejected(raw):
    with pytest.raises(InvalidHouseNumber):
        validate_house_number(raw)


def test_overlong_values_are_rejected():
    with pytest.raises(InvalidHouseNumber):
        validate_house_number("1" * 101)


def test_sort_key_orders_naturally():
    values = ["44-6", "41-2", "40", "43-6", "41", "44", "41-1", "100", "A-1"]
    ordered = sorted(values, key=house_number_sort_key)
    assert ordered == ["40", "41", "41-1", "41-2", "43-6", "44", "44-6", "100", "A-1"]


def test_sort_key_places_missing_sub_unit_before_sub_units():
    key_base = house_number_sort_key("41")
    key_sub = house_number_sort_key("41-1")
    assert key_base < key_sub


def test_sort_key_pads_numerically_not_lexically():
    assert house_number_sort_key("9") < house_number_sort_key("10")
    assert house_number_sort_key("43-2") < house_number_sort_key("43-10")


def test_leading_zero_variants_share_the_same_identity_and_sort_key():
    canonical = validate_house_number("043-06")
    assert canonical == "43-6"
    assert house_number_sort_key(canonical) == house_number_sort_key("43-6")
