from __future__ import annotations

import re

_SEPARATORS = re.compile(r"[\s\-().]+")
_MAX_LENGTH = 9


class InvalidPhone(ValueError):
    pass


def normalize_phone(value) -> str:
    """Return digits only, or ``''`` when empty.

    Accepted lengths: 6, 7, 8 (house/landline) or 9 (mobile).
    The first digit must not be zero.
    """
    if value is None:
        return ""
    text = str(value).strip()
    if not text:
        return ""
    cleaned = _SEPARATORS.sub("", text)
    if cleaned.startswith("+"):
        cleaned = cleaned[1:]
    if not cleaned:
        return ""
    if not cleaned.isdigit():
        raise InvalidPhone("رقم الهاتف يجب أن يحتوي أرقاماً فقط.")
    if len(cleaned) not in (6, 7, 8, 9):
        raise InvalidPhone("رقم الهاتف يجب أن يكون 6 أو 7 أو 8 أرقام للأرضي، أو 9 أرقام للجوال.")
    if cleaned.startswith("0"):
        raise InvalidPhone("رقم الهاتف يجب ألا يبدأ بصفر.")
    if len(cleaned) > _MAX_LENGTH:
        raise InvalidPhone("رقم الهاتف طويل جداً.")
    return cleaned
