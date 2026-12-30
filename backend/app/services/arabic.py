from __future__ import annotations

import re

from .house_number import strip_numeric_segment_zeros

_TRANSLATION = str.maketrans(
    {
        "\u0623": "\u0627",
        "\u0625": "\u0627",
        "\u0622": "\u0627",
        "\u0671": "\u0627",
        "\u0649": "\u064a",
        "\u0629": "\u0647",
        "\u0624": "\u0648",
        "\u0626": "\u064a",
    }
)
_DIACRITICS = re.compile(r"[\u064B-\u0652\u0670\u0640]")
_WHITESPACE = re.compile(r"\s+")
_HYPHEN_RUN = re.compile(r"\s*(?:-\s*)+")
_SPACE_BETWEEN_DIGITS = re.compile(r"(?<=\d)\s+(?=\d)")


def normalize_arabic(value: str) -> str:
    text = str(value or "")
    text = _DIACRITICS.sub("", text)
    text = text.translate(_TRANSLATION)
    text = text.casefold()
    return _WHITESPACE.sub(" ", text).strip()


def normalize_query(value: str) -> str:
    text = normalize_arabic(value)
    text = _HYPHEN_RUN.sub("-", text)
    return _SPACE_BETWEEN_DIGITS.sub("-", text)


def normalize_house_query(value: str) -> str:
    """Normalize a search term the same way stored house numbers are normalized."""
    return strip_numeric_segment_zeros(normalize_query(value))


def build_customer_search_text(
    *,
    full_name: str,
    block: str | None,
    canonical_house_number: str,
    raw_house_number: str,
    notes: str | None,
    location: str | None = None,
    phone: str | None = None,
) -> str:
    parts = [
        full_name or "",
        block or "",
        canonical_house_number or "",
        raw_house_number or "",
        notes or "",
        location or "",
        phone or "",
    ]
    return normalize_arabic(" ".join(parts))
