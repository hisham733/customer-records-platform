from __future__ import annotations

import pytest

from app.services.phone import InvalidPhone, normalize_phone


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("123456", "123456"),
        ("1234567", "1234567"),
        ("12345678", "12345678"),
        ("123456789", "123456789"),
        (" 123-456-789 ", "123456789"),
        ("", ""),
        (None, ""),
    ],
)
def test_normalize_phone_accepts_valid_lengths(raw, expected):
    assert normalize_phone(raw) == expected


@pytest.mark.parametrize(
    "raw",
    ["0123456", "12345", "1234567890", "abc12345", "123-45a", "+967712345678"],
)
def test_normalize_phone_rejects_invalid_values(raw):
    with pytest.raises(InvalidPhone):
        normalize_phone(raw)
