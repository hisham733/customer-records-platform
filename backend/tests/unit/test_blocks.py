from __future__ import annotations

import pytest

from app.services.blocks import InvalidBlock, block_sort_key, clean_block


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("1", "1"),
        ("23", "23"),
        ("0", "0"),
        ("01", "01"),
        ("a", "A"),
        ("b", "B"),
        (" A ", "A"),
    ],
)
def test_clean_block_accepts_numbers_or_a_b(raw, expected):
    assert clean_block(raw) == expected


@pytest.mark.parametrize("raw", ["1A", "1B", "C", "A1", "1-C", "بلوك", "", None])
def test_clean_block_rejects_other_values(raw):
    with pytest.raises(InvalidBlock):
        clean_block(raw)


def test_block_sort_orders_numbers_then_a_then_b():
    values = ["B", "2", "A", "10", "1"]
    assert sorted(values, key=block_sort_key) == ["1", "2", "10", "A", "B"]
