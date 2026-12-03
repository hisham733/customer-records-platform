from __future__ import annotations

from app.services.house_number import house_number_sort_key, normalize_house_number


def test_sort_key_is_stable_for_equivalent_spellings():
    variants = ["43 -- 6", "43-6", "43 - 6"]
    keys = {house_number_sort_key(normalize_house_number(value)) for value in variants}
    assert len(keys) == 1


def test_sort_key_groups_letters_after_numbers():
    assert house_number_sort_key("9") < house_number_sort_key("A")
    assert house_number_sort_key("100") < house_number_sort_key("A-1")


def test_sort_key_uses_full_base_for_tiebreak():
    left = house_number_sort_key("41-1")
    right = house_number_sort_key("41-2")
    assert left < right
