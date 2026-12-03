from __future__ import annotations

import pytest

from app.auth.passwords import (
    hash_password,
    needs_rehash,
    validate_password_length,
    verify_password,
)


def test_hash_is_not_the_password():
    password = "a-long-test-password"
    hashed = hash_password(password)
    assert hashed != password
    assert hashed.startswith("$argon2id$")


def test_verify_accepts_the_right_password():
    hashed = hash_password("correct horse battery")
    assert verify_password(hashed, "correct horse battery") is True


def test_verify_rejects_the_wrong_password():
    hashed = hash_password("correct horse battery")
    assert verify_password(hashed, "wrong horse battery") is False


def test_verify_rejects_an_invalid_hash():
    assert verify_password("not-a-hash", "anything") is False


def test_new_hash_does_not_need_rehash():
    assert needs_rehash(hash_password("long-enough-password")) is False


def test_password_length_is_enforced():
    with pytest.raises(ValueError):
        validate_password_length("short", 12)
    validate_password_length("twelve-chars", 12)
