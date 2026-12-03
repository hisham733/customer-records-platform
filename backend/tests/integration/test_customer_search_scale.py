from __future__ import annotations

import statistics
import time

from app.models.customer import Customer
from app.services.house_number import house_number_sort_key
from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.scale_data import generate_records

pytestmark = requires_db


def seed(db, admin) -> list:
    records = generate_records(8000)
    for start in range(0, len(records), 1000):
        batch = records[start : start + 1000]
        db.add_all(
            [
                Customer(
                    canonical_house_number=record.canonical_house_number,
                    raw_house_number=record.raw_house_number,
                    house_number_sort_key=house_number_sort_key(record.canonical_house_number),
                    full_name=record.full_name,
                    block="1",
                    created_by=admin.id,
                )
                for record in batch
            ]
        )
        db.commit()
    return records


def test_search_first_page_is_fast_at_scale(client, db, admin):
    records = seed(db, admin)
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200

    queries = ["1", "10", "41", "100", "resident", "notfound", "", "7", "20", "43"]
    durations: list[float] = []
    for _ in range(2):
        for query in queries:
            started = time.monotonic()
            response = client.get("/api/customers", params={"q": query, "page": 1, "page_size": 50})
            durations.append(time.monotonic() - started)
            assert response.status_code == 200, response.json()

    p95 = statistics.quantiles(durations, n=20)[-1]
    assert p95 < 1.0, f"p95 search took {p95:.3f}s"

    first = client.get("/api/customers", params={"page": 1, "page_size": 50}).json()
    assert first["total"] == 8000
    canonical = [item["canonical_house_number"] for item in first["items"]]
    assert canonical == [record.canonical_house_number for record in records[:50]]


def test_paging_returns_every_record_once_in_order(client, db, admin):
    records = seed(db, admin)
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200

    seen: list[str] = []
    page = 1
    while True:
        body = client.get(
            "/api/customers", params={"page": page, "page_size": 200}
        ).json()
        if not body["items"]:
            break
        seen.extend(item["id"] for item in body["items"])
        page += 1
        if page > 100:
            raise AssertionError("paging did not terminate")

    assert len(seen) == 8000
    assert len(set(seen)) == 8000

    all_canonical = [record.canonical_house_number for record in records]
    first_page = client.get("/api/customers", params={"page": 1, "page_size": 50}).json()
    assert [item["canonical_house_number"] for item in first_page["items"]] == all_canonical[:50]
