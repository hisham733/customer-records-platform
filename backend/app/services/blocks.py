from __future__ import annotations

import re

_MAX_LENGTH = 100
_NUMERIC_BLOCK = re.compile(r"^[0-9]+$")


class InvalidBlock(ValueError):
    pass


def clean_block(value) -> str:
    """Return a trimmed, non-empty block or raise ``InvalidBlock``."""
    if value is None:
        raise InvalidBlock("block is required")
    text = str(value).strip()
    if not text:
        raise InvalidBlock("block is required")
    if len(text) > _MAX_LENGTH:
        raise InvalidBlock(f"block must be at most {_MAX_LENGTH} characters")
    return text


def block_key(block: str) -> str:
    """Case/space-insensitive key used for uniqueness and matching."""
    return block.strip().lower()


def block_sort_key(block: str) -> str:
    """Natural ordering key: numeric blocks first, then text blocks."""
    cleaned = block.strip()
    if _NUMERIC_BLOCK.fullmatch(cleaned):
        base = f"A{int(cleaned):012d}"
    else:
        base = f"B{cleaned.lower()}"
    return f"{base}|{cleaned.lower()}"
