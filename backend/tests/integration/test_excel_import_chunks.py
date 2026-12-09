from __future__ import annotations

from contextlib import contextmanager
from io import BytesIO

import pytest
from openpyxl import Workbook
from sqlalchemy import event

from app.database import get_engine
from app.services import excel_import as import_service
from tests.conftest import ADMIN_PASSWORD, login, requires_db

pytestmark = requires_db

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def workbook_bytes(headers: list[str], rows: list[list]) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def import_rows(client, headers: list[str], rows: list[list]) -> dict:
    response = client.post(
        "/api/excel/import",
        files={"file": ("customers.xlsx", workbook_bytes(headers, rows), XLSX)},
    )
    assert response.status_code == 202, response.json()
    return client.get(f"/api/excel/jobs/{response.json()['job']['id']}").json()


@contextmanager
def count_commits():
    counts = [0]

    def on_commit(conn) -> None:
        counts[0] += 1

    engine = get_engine()
    event.listen(engine, "commit", on_commit)
    try:
        yield counts
    finally:
        event.remove(engine, "commit", on_commit)


@pytest.mark.parametrize(
    ("row_count", "expected_data_commits"),
    [(249, 1), (250, 1), (251, 2), (500, 2), (0, 0)],
)
def test_chunk_commit_boundaries(
    client, admin, import_staging_root, row_count, expected_data_commits
):
    admin_login(client)
    with count_commits() as baseline:
        empty = import_rows(client, ["Raw House Number", "Block", "Full Name"], [])
    assert empty["status"] == "completed"

    rows = [[str(index), "1", f"Resident {index}"] for index in range(1, row_count + 1)]
    with count_commits() as commits:
        job = import_rows(client, ["Raw House Number", "Block", "Full Name"], rows)

    assert job["status"] == "completed"
    assert job["total_rows"] == row_count
    assert job["processed_rows"] == row_count
    assert job["created_count"] == row_count
    assert job["issues_count"] == 0
    assert commits[0] - baseline[0] == expected_data_commits


def test_failed_row_does_not_leave_seen_key_or_counters(
    client, admin, import_staging_root, monkeypatch
):
    admin_login(client)
    original = import_service.record_owner_history

    def fail_bad_owner(*args, **kwargs):
        if kwargs.get("owner_name") == "Bad":
            raise RuntimeError("forced owner-history failure")
        return original(*args, **kwargs)

    monkeypatch.setattr(import_service, "record_owner_history", fail_bad_owner)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["80", "1", "Bad"], ["80", "1", "Good"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 1
    assert job["issues_count"] == 1
    item = client.get("/api/customers", params={"house": "80"}).json()["items"][0]
    assert item["full_name"] == "Good"


def test_failure_in_first_chunk_rolls_back_all_uncommitted_rows(
    client, admin, import_staging_root, monkeypatch
):
    admin_login(client)
    from app.excel.import_workbook import iter_rows as real_iter_rows

    def fail_after_ten(path):
        for index, row in enumerate(real_iter_rows(path), start=1):
            if index > 10:
                raise RuntimeError("forced chunk failure")
            yield row

    monkeypatch.setattr(import_service, "iter_rows", fail_after_ten)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [[str(index), "1", f"Resident {index}"] for index in range(1, 21)],
    )

    assert job["status"] == "failed"
    assert job["created_count"] == 0
    assert client.get("/api/customers").json()["total"] == 0


def test_failure_in_second_chunk_preserves_first_committed_chunk(
    client, admin, import_staging_root, monkeypatch
):
    admin_login(client)
    from app.excel.import_workbook import iter_rows as real_iter_rows

    def fail_after_250(path):
        for index, row in enumerate(real_iter_rows(path), start=1):
            if index > 250:
                raise RuntimeError("forced chunk failure")
            yield row

    monkeypatch.setattr(import_service, "iter_rows", fail_after_250)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [[str(index), "1", f"Resident {index}"] for index in range(1, 301)],
    )

    assert job["status"] == "failed"
    assert job["processed_rows"] == 250
    assert job["created_count"] == 250
    assert client.get("/api/customers").json()["total"] == 250
