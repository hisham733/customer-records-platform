from __future__ import annotations

import logging

from tests.conftest import ADMIN_PASSWORD, login, requires_db

pytestmark = requires_db


def test_login_never_logs_secrets(client, admin, caplog):
    with caplog.at_level(logging.DEBUG):
        login(client, "admin", ADMIN_PASSWORD)
        login(client, "admin", "a-wrong-password-value")

    token = client.cookies.get("records_session") or ""
    combined = "\n".join(
        f"{record.getMessage()} {record.__dict__}" for record in caplog.records
    )

    assert ADMIN_PASSWORD not in combined
    assert "a-wrong-password-value" not in combined
    assert "$argon2" not in combined
    assert (token and token not in combined) or not token
