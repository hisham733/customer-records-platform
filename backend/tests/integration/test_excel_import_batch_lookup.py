from __future__ import annotations

from contextlib import contextmanager
from io import BytesIO

from openpyxl import Workbook
from sqlalchemy import event, func, select
from sqlalchemy.orm import Session

from app.database import get_engine, get_session_factory
from app.models.customer import Customer
from app.models.owner_history import CustomerOwnerHistory
from app.services import excel_import as import_service
from app.services.blocks import block_sort_key
from app.services.house_number import house_number_sort_key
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
def count_customer_lookups():
    counts = [0]

    def after_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        normalized = " ".join(statement.lower().split())
        if (
            normalized.startswith("select")
            and "from customers" in normalized
            and "canonical_house_number" in normalized
        ):
            counts[0] += 1

    engine = get_engine()
    event.listen(engine, "after_cursor_execute", after_cursor_execute)
    try:
        yield counts
    finally:
        event.remove(engine, "after_cursor_execute", after_cursor_execute)


def test_first_import_skips_customer_lookups_and_keeps_blank_name(
    client, admin, import_staging_root
):
    admin_login(client)
    rows = [[str(index), "1", f"Resident {index}"] for index in range(1, 251)]
    rows.append(["251", "1", ""])

    with count_customer_lookups() as lookups:
        job = import_rows(client, ["Raw House Number", "Block", "Full Name"], rows)

    assert job["status"] == "completed"
    assert job["created_count"] == 251
    assert job["issues_count"] == 0
    assert lookups[0] == 0
    unknown = client.get("/api/customers", params={"house": "251"}).json()["items"][0]
    assert unknown["full_name"] == "غير معروف"


def test_reimport_existing_customers_uses_one_lookup_per_chunk(
    client, admin, import_staging_root
):
    admin_login(client)
    headers = ["Raw House Number", "Block", "Full Name"]
    rows = [[str(index), "1", f"Resident {index}"] for index in range(1, 252)]
    first = import_rows(client, headers, rows)
    assert first["created_count"] == 251

    updated_rows = [[str(index), "1", f"Updated {index}"] for index in range(1, 252)]
    with count_customer_lookups() as lookups:
        second = import_rows(client, headers, updated_rows)

    assert second["status"] == "completed"
    assert second["created_count"] == 0
    assert second["updated_count"] == 251
    assert second["issues_count"] == 0
    assert lookups[0] == 2


def test_invalid_rows_still_report_issues_without_losing_valid_rows(
    client, admin, import_staging_root
):
    admin_login(client)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Phone", "Location"],
        [
            ["", "1", "No House", "", ""],
            ["bad", "1", "Bad House", "", ""],
            ["10", "", "Missing Block", "", ""],
            ["11", "1", "Bad Phone", "abc", ""],
            ["12", "1", "Long Location", "", "x" * 256],
            ["13", "1", "Good", "", ""],
            ["13", "1", "Duplicate", "", ""],
        ],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 1
    assert job["issues_count"] == 6
    assert client.get("/api/customers", params={"house": "13"}).json()["total"] == 1


def test_failed_existing_update_evicts_map_entry_before_next_row(
    client, admin, import_staging_root, monkeypatch
):
    admin_login(client)
    existing = client.post(
        "/api/customers",
        json={"raw_house_number": "80", "block": "1", "full_name": "Original"},
    ).json()
    original = import_service.record_owner_history

    def fail_bad_update(*args, **kwargs):
        if kwargs.get("owner_name") == "Bad Updated":
            raise RuntimeError("forced owner-history failure")
        return original(*args, **kwargs)

    monkeypatch.setattr(import_service, "record_owner_history", fail_bad_update)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["80", "1", "Bad Updated"], ["80", "1", "Good Updated"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 1
    assert job["issues_count"] == 1
    refreshed = client.get(f"/api/customers/{existing['id']}").json()
    assert refreshed["full_name"] == "Good Updated"
    assert client.get("/api/customers").json()["total"] == 1


def test_generator_failure_after_ten_rows_processes_partial_buffer(
    client, admin, import_staging_root, monkeypatch
):
    admin_login(client)
    from app.excel.import_workbook import iter_rows as real_iter_rows

    def fail_after_ten(path):
        for index, row in enumerate(real_iter_rows(path), start=1):
            if index > 10:
                raise RuntimeError("forced chunk failure")
            yield row

    processed_rows = []
    original_apply_row = import_service._apply_row

    def track_apply_row(*args, **kwargs):
        processed_rows.append(args[2])
        return original_apply_row(*args, **kwargs)

    monkeypatch.setattr(import_service, "iter_rows", fail_after_ten)
    monkeypatch.setattr(import_service, "_apply_row", track_apply_row)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [[str(index), "1", f"Resident {index}"] for index in range(1, 21)],
    )

    assert job["status"] == "failed"
    assert job["processed_rows"] == 0
    assert job["created_count"] == 0
    assert len(processed_rows) == 10
    assert client.get("/api/customers").json()["total"] == 0


def test_concurrent_creation_recovers_to_update_without_failed_row(
    client, admin, import_staging_root
):
    admin_login(client)
    injected = [False]

    def before_flush(session, flush_context, instances):
        if injected[0]:
            return
        pending = [
            obj
            for obj in session.new
            if isinstance(obj, Customer)
            and obj.canonical_house_number == "70"
            and obj.full_name == "Imported"
        ]
        if not pending:
            return
        injected[0] = True
        with get_session_factory()() as other:
            other.add(
                Customer(
                    canonical_house_number="70",
                    raw_house_number="70",
                    house_number_sort_key=house_number_sort_key("70"),
                    full_name="Concurrent",
                    block="1",
                    block_sort_key=block_sort_key("1"),
                )
            )
            other.commit()

    event.listen(Session, "before_flush", before_flush)
    try:
        job = import_rows(
            client,
            ["Raw House Number", "Block", "Full Name"],
            [["70", "1", "Imported"]],
        )
    finally:
        event.remove(Session, "before_flush", before_flush)

    assert injected[0] is True
    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 1
    assert job["issues_count"] == 0
    item = client.get("/api/customers", params={"house": "70"}).json()["items"][0]
    assert item["full_name"] == "Imported"
    assert client.get("/api/customers").json()["total"] == 1


def test_batch_lookup_preserves_duplicate_and_owner_history_counts(
    client, admin, import_staging_root, db
):
    admin_login(client)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["81", "1", "First"], ["81", "1", "Duplicate"], ["82", "1", "Second"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 2
    assert job["issues_count"] == 1
    assert db.scalar(select(func.count()).select_from(Customer)) == 2
    assert db.scalar(select(func.count()).select_from(CustomerOwnerHistory)) == 2
    assert (
        db.scalar(
            select(func.count())
            .select_from(Customer)
            .where(Customer.full_name == "First")
        )
        == 1
    )
