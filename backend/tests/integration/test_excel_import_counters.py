from __future__ import annotations

from contextlib import contextmanager
from io import BytesIO

from openpyxl import Workbook
from sqlalchemy import event, func, select

from app.database import get_engine
from app.models.attachment import Attachment
from app.models.audit_event import AuditEvent
from app.models.import_issue import ImportIssue
from app.services import excel_import as import_service
from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.attachment_data import PDF_BYTES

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
def count_import_job_updates():
    counts = [0]

    def before_cursor_execute(conn, cursor, statement, parameters, context, executemany):
        normalized = " ".join(statement.lower().split())
        if normalized.startswith("update import_jobs"):
            counts[0] += 1

    engine = get_engine()
    event.listen(engine, "before_cursor_execute", before_cursor_execute)
    try:
        yield counts
    finally:
        event.remove(engine, "before_cursor_execute", before_cursor_execute)


def test_first_import_persists_exact_final_counters(client, admin, import_staging_root):
    admin_login(client)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["1", "1", "One"], ["2", "1", "Two"], ["3", "1", "Three"]],
    )

    assert job["status"] == "completed"
    assert job["processed_rows"] == 3
    assert job["created_count"] == 3
    assert job["updated_count"] == 0
    assert job["files_ingested_count"] == 0
    assert job["issues_count"] == 0


def test_reimport_persists_exact_final_counters(client, admin, import_staging_root):
    admin_login(client)
    headers = ["Raw House Number", "Block", "Full Name"]
    first = import_rows(client, headers, [["1", "1", "One"], ["2", "1", "Two"]])
    assert first["created_count"] == 2

    second = import_rows(client, headers, [["1", "1", "One Updated"], ["2", "1", "Two Updated"]])
    assert second["status"] == "completed"
    assert second["processed_rows"] == 2
    assert second["created_count"] == 0
    assert second["updated_count"] == 2
    assert second["files_ingested_count"] == 0
    assert second["issues_count"] == 0


def test_row_failure_does_not_increment_counters(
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
        [["10", "1", "Good One"], ["11", "1", "Bad"], ["12", "1", "Good Two"]],
    )

    assert job["status"] == "completed"
    assert job["processed_rows"] == 3
    assert job["created_count"] == 2
    assert job["updated_count"] == 0
    assert job["issues_count"] == 1
    assert client.get("/api/customers").json()["total"] == 2


def test_chunk_failure_persists_only_committed_counters(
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
    assert job["issues_count"] == 0
    assert client.get("/api/customers").json()["total"] == 250


def test_generator_failure_after_partial_buffer_keeps_counters_uncommitted(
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
    assert job["processed_rows"] == 0
    assert job["created_count"] == 0
    assert job["issues_count"] == 0
    assert client.get("/api/customers").json()["total"] == 0


def test_issue_counter_matches_persisted_import_issues(
    client, admin, import_staging_root, db
):
    admin_login(client)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [
            ["", "1", "Missing House"],
            ["bad", "1", "Bad House"],
            ["20", "1", "Good"],
            ["20", "1", "Duplicate"],
        ],
    )

    assert job["status"] == "completed"
    assert job["issues_count"] == 3
    persisted = db.scalar(
        select(func.count())
        .select_from(ImportIssue)
        .where(ImportIssue.job_id == job["id"])
    )
    assert persisted == 3


def test_files_ingested_counter_matches_attachment_rows(
    client, admin, import_staging_root, legacy_root, attachment_root, db
):
    admin_login(client)
    (legacy_root / "counter.pdf").write_bytes(PDF_BYTES)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        [["30", "1", "With File", "C:\\LegacyDocs\\counter.pdf"]],
    )

    assert job["status"] == "completed"
    assert job["files_ingested_count"] == 1
    assert job["issues_count"] == 0
    assert db.scalar(select(func.count()).select_from(Attachment)) == 1


def test_final_audit_metadata_matches_persisted_counters(
    client, admin, import_staging_root, db
):
    admin_login(client)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["40", "1", "One"], ["41", "1", "Two"]],
    )

    event = db.execute(
        select(AuditEvent)
        .where(
            AuditEvent.action == "import.completed",
            AuditEvent.entity_id == job["id"],
        )
        .order_by(AuditEvent.occurred_at.desc())
    ).scalar_one()
    assert event.audit_metadata["created_count"] == job["created_count"]
    assert event.audit_metadata["updated_count"] == job["updated_count"]
    assert (
        event.audit_metadata["files_ingested_count"]
        == job["files_ingested_count"]
    )
    assert event.audit_metadata["issues_count"] == job["issues_count"]


def test_progress_is_persisted_at_chunk_boundaries(client, admin, import_staging_root):
    admin_login(client)
    rows = [[str(index), "1", f"Resident {index}"] for index in range(1, 252)]

    with count_import_job_updates() as updates:
        job = import_rows(client, ["Raw House Number", "Block", "Full Name"], rows)

    assert job["status"] == "completed"
    assert job["processed_rows"] == 251
    assert job["created_count"] == 251
    assert updates[0] <= 7
    assert updates[0] < len(rows)


def test_concurrent_conflict_recovery_still_updates(
    client, admin, import_staging_root
):
    admin_login(client)
    from sqlalchemy.orm import Session

    from app.database import get_session_factory
    from app.models.customer import Customer
    from app.services.blocks import block_sort_key
    from app.services.house_number import house_number_sort_key

    injected = [False]

    def before_flush(session, flush_context, instances):
        if injected[0]:
            return
        pending = [
            obj
            for obj in session.new
            if isinstance(obj, Customer)
            and obj.canonical_house_number == "50"
            and obj.full_name == "Imported"
        ]
        if not pending:
            return
        injected[0] = True
        with get_session_factory()() as other:
            other.add(
                Customer(
                    canonical_house_number="50",
                    raw_house_number="50",
                    house_number_sort_key=house_number_sort_key("50"),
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
            [["50", "1", "Imported"]],
        )
    finally:
        event.remove(Session, "before_flush", before_flush)

    assert injected[0] is True
    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 1
    assert job["issues_count"] == 0
    item = client.get("/api/customers", params={"house": "50"}).json()["items"][0]
    assert item["full_name"] == "Imported"
