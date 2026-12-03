from __future__ import annotations

import string

from app.services.attachments import generate_public_token

URL_SAFE = set(string.ascii_letters + string.digits + "-_")


def test_tokens_are_43_url_safe_characters():
    token = generate_public_token()
    assert len(token) == 43
    assert set(token) <= URL_SAFE


def test_tokens_are_unique():
    tokens = {generate_public_token() for _ in range(1000)}
    assert len(tokens) == 1000
