from __future__ import annotations

from contextlib import contextmanager
from io import BytesIO

import pytest
from openpyxl import Workbook
from sqlalchemy import event, select
from sqlalchemy.exc import IntegrityError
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
def count_savepoints():
    counts = [0]

    def before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        if "savepoint" in " ".join(statement.lower().split()):
            counts[0] += 1

    engine = get_engine()
    event.listen(engine, "before_cursor_execute", before_cursor_execute)
    try:
        yield counts
    finally:
        event.remove(engine, "before_cursor_execute", before_cursor_execute)


class _Diag:
    def __init__(self, constraint_name: str) -> None:
        self.constraint_name = constraint_name


class _Orig:
    def __init__(self, constraint_name: str, sqlstate: str = "23505") -> None:
        self.diag = _Diag(constraint_name)
        self.sqlstate = sqlstate


def _integrity_error(constraint_name: str) -> IntegrityError:
    return IntegrityError("test", {}, _Orig(constraint_name))


def test_normal_first_import_uses_only_outer_row_savepoints(
    client, admin, import_staging_root
):
    admin_login(client)
    with count_savepoints() as savepoints:
        job = import_rows(
            client,
            ["Raw House Number", "Block", "Full Name"],
            [["1", "1", "One"], ["2", "1", "Two"], ["3", "1", "Three"]],
        )

    assert job["status"] == "completed"
    assert job["created_count"] == 3
    assert savepoints[0] == 6


def test_concurrent_creation_recovers_as_update_with_one_history_row(
    client, admin, import_staging_root, db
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
            and obj.canonical_house_number == "60"
            and obj.full_name == "Imported"
        ]
        if not pending:
            return
        injected[0] = True
        with get_session_factory()() as other:
            other.add(
                Customer(
                    canonical_house_number="60",
                    raw_house_number="60",
                    house_number_sort_key=house_number_sort_key("60"),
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
            [["60", "1", "Imported"]],
        )
    finally:
        event.remove(Session, "before_flush", before_flush)

    assert injected[0] is True
    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 1
    assert job["issues_count"] == 0
    customer = db.execute(
        select(Customer).where(Customer.canonical_house_number == "60")
    ).scalar_one()
    history = db.execute(
        select(CustomerOwnerHistory).where(
            CustomerOwnerHistory.customer_id == customer.id
        )
    ).scalars().all()
    assert len(history) == 1
    assert history[0].owner_name == "Imported"
    assert history[0].previous_name == "Concurrent"
    assert history[0].action == "changed"


def test_conflict_without_targeted_lookup_fails_one_row(
    client, admin, import_staging_root, monkeypatch
):
    admin_login(client)
    existing = client.post(
        "/api/customers",
        json={"raw_house_number": "61", "block": "1", "full_name": "Existing"},
    ).json()
    monkeypatch.setattr(import_service, "_load_customers_for_keys", lambda db, keys: {})
    monkeypatch.setattr(import_service, "_find_customer", lambda db, canonical, block: None)

    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["61", "1", "Imported"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 0
    assert job["issues_count"] == 1
    assert client.get(f"/api/customers/{existing['id']}").json()["full_name"] == "Existing"


def test_retry_failure_creates_one_issue_without_history_duplication(
    client, admin, import_staging_root, legacy_root, attachment_root, monkeypatch, db
):
    admin_login(client)
    existing = client.post(
        "/api/customers",
        json={"raw_house_number": "62", "block": "1", "full_name": "Original"},
    ).json()
    (legacy_root / "retry.pdf").write_bytes(b"%PDF-1.4\n")
    monkeypatch.setattr(import_service, "_load_customers_for_keys", lambda db, keys: {})
    original = import_service.record_owner_history

    def fail_retry(*args, **kwargs):
        if kwargs.get("owner_name") == "Retry Name":
            raise RuntimeError("forced retry failure")
        return original(*args, **kwargs)

    monkeypatch.setattr(import_service, "record_owner_history", fail_retry)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        [["62", "1", "Retry Name", "C:\\LegacyDocs\\retry.pdf"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 0
    assert job["issues_count"] == 1
    assert client.get(f"/api/customers/{existing['id']}").json()["full_name"] == "Original"
    assert not list(attachment_root.rglob("*"))
    history = db.execute(
        select(CustomerOwnerHistory).where(
            CustomerOwnerHistory.customer_id == existing["id"]
        )
    ).scalars().all()
    assert len(history) == 1
    assert history[0].owner_name == "Original"
    assert history[0].action == "initial"


def test_unrelated_integrity_errors_are_not_customer_conflicts():
    assert import_service._is_customer_key_conflict(
        _integrity_error("ux_customers_block_canonical")
    )
    assert not import_service._is_customer_key_conflict(
        _integrity_error("customers_pkey")
    )
    assert not import_service._is_customer_key_conflict(
        _integrity_error("ix_attachments_stored_path")
    )


@pytest.mark.parametrize(
    "constraint_name", ["customers_pkey", "ix_attachments_stored_path"]
)
def test_unrelated_integrity_error_is_not_retried(
    client, admin, import_staging_root, monkeypatch, constraint_name
):
    admin_login(client)
    original = import_service._apply_row

    def raise_unrelated(*args, **kwargs):
        if not getattr(raise_unrelated, "raised", False):
            raise_unrelated.raised = True
            raise _integrity_error(constraint_name)
        return original(*args, **kwargs)

    raise_unrelated.raised = False
    monkeypatch.setattr(import_service, "_apply_row", raise_unrelated)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["63", "1", "One"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 0
    assert job["issues_count"] == 1
    assert client.get("/api/customers").json()["total"] == 0
