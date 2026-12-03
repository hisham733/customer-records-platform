from __future__ import annotations

import re

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9._-]{3,50}$")


class InvalidUsername(ValueError):
    pass


def validate_username(username: str) -> str:
    cleaned = (username or "").strip()
    if not USERNAME_PATTERN.fullmatch(cleaned):
        raise InvalidUsername(
            "username must be 3-50 characters using letters, digits, dot, underscore, or hyphen"
        )
    return cleaned
