from __future__ import annotations

import re

_HYPHEN_RUN = re.compile(r"\s*(?:-\s*)+")
_SPACE_BETWEEN_DIGITS = re.compile(r"(?<=\d)\s+(?=\d)")
_NUMERIC_SEGMENT = re.compile(r"^[0-9]+$")
_NUMERIC_HOUSE = re.compile(r"^[0-9]+(?:-[0-9]+)*$")
_MAX_LENGTH = 100


class InvalidHouseNumber(ValueError):
    pass


def strip_numeric_segment_zeros(value: str) -> str:
    """Drop leading zeros from each all-numeric hyphen-separated segment.

    ``43-06`` and ``43-6`` become the same identity, while non-numeric
    segments (for example ``A-06`` -> ``A-6``) keep letters untouched.
    """
    segments = []
    for segment in value.split("-"):
        if _NUMERIC_SEGMENT.fullmatch(segment):
            segments.append(segment.lstrip("0") or "0")
        else:
            segments.append(segment)
    return "-".join(segments)


def normalize_house_number(raw: str) -> str:
    """Apply the constitution's rules plus numeric leading-zero folding."""
    if not isinstance(raw, str):
        raise InvalidHouseNumber("house number must be text")
    trimmed = raw.strip()
    collapsed = _HYPHEN_RUN.sub("-", trimmed)
    collapsed = _SPACE_BETWEEN_DIGITS.sub("-", collapsed)
    return strip_numeric_segment_zeros(collapsed.strip())


def validate_house_number(raw: str) -> str:
    canonical = normalize_house_number(raw)
    if len(raw) > _MAX_LENGTH or len(canonical) > _MAX_LENGTH:
        raise InvalidHouseNumber(f"house number must be at most {_MAX_LENGTH} characters")
    if not canonical:
        raise InvalidHouseNumber("house number must not be empty")
    if set(canonical) <= {"-"}:
        raise InvalidHouseNumber("house number must contain a digit")
    if not _NUMERIC_HOUSE.fullmatch(canonical):
        raise InvalidHouseNumber("house number must contain digits and hyphens only")
    return canonical


def house_number_sort_key(canonical: str) -> str:
    base, separator, remainder = canonical.partition("-")
    sub_unit = remainder.split("-", 1)[0] if separator else ""

    if base.isdigit():
        base_part = f"A{int(base):012d}"
    else:
        base_part = f"B{base.lower()}"

    if not sub_unit:
        sub_part = "-000000"
    elif sub_unit.isdigit():
        sub_part = f"-{int(sub_unit):06d}"
    else:
        sub_part = f"-Z{sub_unit.lower()}"

    return f"{base_part}{sub_part}|{canonical.lower()}"
