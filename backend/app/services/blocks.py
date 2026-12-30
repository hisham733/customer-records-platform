from __future__ import annotations

import re

_MAX_LENGTH = 100
_NUMERIC_BLOCK = re.compile(r"^[0-9]+$")
_LETTER_BLOCK = re.compile(r"^[AB]$")


class InvalidBlock(ValueError):
    pass


def clean_block(value) -> str:
    """Return a trimmed block that is a number or A/B, or raise ``InvalidBlock``."""
    if value is None:
        raise InvalidBlock("البلوك مطلوب.")
    text = str(value).strip().upper()
    if not text:
        raise InvalidBlock("البلوك مطلوب.")
    if len(text) > _MAX_LENGTH:
        raise InvalidBlock(f"البلوك يجب ألا يتجاوز {_MAX_LENGTH} حرفاً.")
    if not (_NUMERIC_BLOCK.fullmatch(text) or _LETTER_BLOCK.fullmatch(text)):
        raise InvalidBlock("البلوك يجب أن يكون رقماً أو A أو B فقط.")
    return text


def block_key(block: str) -> str:
    """Case/space-insensitive key used for uniqueness and matching."""
    return block.strip().lower()


def block_sort_key(block: str) -> str:
    """Natural ordering: numeric blocks first, then A, then B."""
    cleaned = block.strip().upper()
    if _NUMERIC_BLOCK.fullmatch(cleaned):
        base = f"A{int(cleaned):012d}"
    else:
        base = f"B{cleaned}"
    return f"{base}|{cleaned.lower()}"
