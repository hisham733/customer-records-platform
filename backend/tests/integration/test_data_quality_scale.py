from __future__ import annotations

import time

from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.data_quality_data import add_many_customers

pytestmark = requires_db


def test_data_quality_is_fast_at_eight_thousand(client, db, admin):
    add_many_customers(db, admin, 8000)
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200

    for path, params in (
        ("/api/data-quality/summary", None),
        ("/api/data-quality/duplicates", {"page": 1}),
        ("/api/data-quality/missing-block", {"page": 1}),
    ):
        started = time.monotonic()
        response = client.get(path, params=params)
        elapsed = time.monotonic() - started
        assert response.status_code == 200
        assert elapsed < 2.0, f"{path} took {elapsed:.2f}s"
    assert client.get("/api/data-quality/summary").json()["total_customers"] == 8000
