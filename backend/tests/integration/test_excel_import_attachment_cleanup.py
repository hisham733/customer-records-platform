from __future__ import annotations

import uuid
from io import BytesIO

from openpyxl import Workbook
from sqlalchemy import func, select

from app.config import get_settings
from app.models.attachment import Attachment
from app.models.import_issue import ImportIssue
from app.services import attachments as attachment_service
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


def all_attachment_files(root):
    return sorted(path for path in root.rglob("*") if path.is_file())


def test_failed_row_cleans_copied_file_and_preserves_preexisting(
    client, admin, import_staging_root, legacy_root, attachment_root, monkeypatch
):
    admin_login(client)
    (legacy_root / "row.pdf").write_bytes(PDF_BYTES)
    preexisting = attachment_root / "preexisting.txt"
    preexisting.write_text("keep")
    original_add_issue = import_service._add_issue

    def fail_on_missing_file(*args, **kwargs):
        if kwargs.get("issue_code") == "missing_file":
            raise RuntimeError("forced failure after file copy")
        return original_add_issue(*args, **kwargs)

    monkeypatch.setattr(import_service, "_add_issue", fail_on_missing_file)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1", "Attachment 2"],
        [["80", "1", "Owner", "C:\\LegacyDocs\\row.pdf", "C:\\LegacyDocs\\missing.pdf"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["issues_count"] == 1
    assert client.get("/api/customers").json()["total"] == 0
    assert all_attachment_files(attachment_root) == [preexisting]


def test_chunk_failure_cleans_only_current_chunk_files(
    client, admin, import_staging_root, legacy_root, attachment_root, monkeypatch, db
):
    admin_login(client)
    (legacy_root / "first.pdf").write_bytes(PDF_BYTES)
    (legacy_root / "second.pdf").write_bytes(PDF_BYTES)
    preexisting = attachment_root / "preexisting.txt"
    preexisting.write_text("keep")

    rows = [[str(index), "1", f"Resident {index}", ""] for index in range(1, 251)]
    rows[0][3] = "C:\\LegacyDocs\\first.pdf"
    rows.append(["251", "1", "Second File", "C:\\LegacyDocs\\second.pdf"])
    rows.append(["252", "1", "Never Processed", ""])

    from app.excel.import_workbook import iter_rows as real_iter_rows

    def fail_after_251(path):
        for index, row in enumerate(real_iter_rows(path), start=1):
            if index > 251:
                raise RuntimeError("forced chunk failure")
            yield row

    monkeypatch.setattr(import_service, "iter_rows", fail_after_251)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        rows,
    )

    assert job["status"] == "failed"
    assert job["processed_rows"] == 250
    assert job["created_count"] == 250
    assert client.get("/api/customers").json()["total"] == 250
    assert db.scalar(select(func.count()).select_from(Attachment)) == 1
    assert preexisting.exists()
    assert len([p for p in attachment_root.rglob("*.pdf") if p.is_file()]) == 1


def test_successful_chunk_keeps_files_and_attachment_rows(
    client, admin, import_staging_root, legacy_root, attachment_root, db
):
    admin_login(client)
    (legacy_root / "keep.pdf").write_bytes(PDF_BYTES)

    rows = [[str(index), "1", f"Resident {index}", ""] for index in range(1, 251)]
    rows[0][3] = "C:\\LegacyDocs\\keep.pdf"
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        rows,
    )

    assert job["status"] == "completed"
    assert job["files_ingested_count"] == 1
    assert db.scalar(select(func.count()).select_from(Attachment)) == 1
    assert len([p for p in attachment_root.rglob("*.pdf") if p.is_file()]) == 1


def test_cleanup_does_not_delete_referenced_attachment(
    client, admin, import_staging_root, legacy_root, attachment_root, db
):
    admin_login(client)
    (legacy_root / "referenced.pdf").write_bytes(PDF_BYTES)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        [["90", "1", "Referenced", "C:\\LegacyDocs\\referenced.pdf"]],
    )
    assert job["status"] == "completed"
    attachment = db.execute(select(Attachment)).scalar_one()
    path = next(p for p in attachment_root.rglob("*.pdf") if p.is_file())

    import_service._cleanup_uncommitted_files(
        db, [attachment.stored_path], get_settings(), reason="test"
    )
    assert path.exists()
    assert db.get(Attachment, attachment.id) is not None


def test_cleanup_failure_does_not_replace_import_failure(
    client, admin, import_staging_root, legacy_root, attachment_root, monkeypatch
):
    admin_login(client)
    (legacy_root / "row.pdf").write_bytes(PDF_BYTES)
    original_add_issue = import_service._add_issue

    def fail_on_missing_file(*args, **kwargs):
        if kwargs.get("issue_code") == "missing_file":
            raise RuntimeError("original import row failure")
        return original_add_issue(*args, **kwargs)

    failed_unlinks = []

    def fail_unlink(path):
        failed_unlinks.append(path)
        raise OSError("forced cleanup failure")

    monkeypatch.setattr(import_service, "_add_issue", fail_on_missing_file)
    monkeypatch.setattr(import_service, "unlink_file", fail_unlink)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1", "Attachment 2"],
        [["91", "1", "Owner", "C:\\LegacyDocs\\row.pdf", "C:\\LegacyDocs\\missing.pdf"]],
    )

    assert job["status"] == "completed"
    assert job["issues_count"] == 1
    assert failed_unlinks


def test_retry_after_rollback_creates_clean_attachment(
    client, admin, import_staging_root, legacy_root, attachment_root, monkeypatch
):
    admin_login(client)
    (legacy_root / "retry.pdf").write_bytes(PDF_BYTES)
    original_add_issue = import_service._add_issue

    def fail_on_missing_file(*args, **kwargs):
        if kwargs.get("issue_code") == "missing_file":
            raise RuntimeError("forced failure after file copy")
        return original_add_issue(*args, **kwargs)

    monkeypatch.setattr(import_service, "_add_issue", fail_on_missing_file)
    first = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1", "Attachment 2"],
        [["92", "1", "Retry", "C:\\LegacyDocs\\retry.pdf", "C:\\LegacyDocs\\missing.pdf"]],
    )
    assert first["status"] == "completed"
    assert first["issues_count"] == 1
    assert not list(attachment_root.rglob("*.pdf"))

    monkeypatch.setattr(import_service, "_add_issue", original_add_issue)
    second = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        [["92", "1", "Retry", "C:\\LegacyDocs\\retry.pdf"]],
    )
    assert second["status"] == "completed"
    assert second["files_ingested_count"] == 1
    assert len([p for p in attachment_root.rglob("*.pdf") if p.is_file()]) == 1
    assert client.get("/api/customers", params={"house": "92"}).json()["total"] == 1


def test_issue_counts_match_persisted_issues_after_chunk_failure(
    client, admin, import_staging_root, db, monkeypatch
):
    admin_login(client)
    rows = [["", "1", f"Missing House {index}"] for index in range(1, 252)]
    rows.append(["", "1", "Never Processed"])
    from app.excel.import_workbook import iter_rows as real_iter_rows

    def fail_after_251(path):
        for index, row in enumerate(real_iter_rows(path), start=1):
            if index > 251:
                raise RuntimeError("forced chunk failure")
            yield row

    monkeypatch.setattr(import_service, "iter_rows", fail_after_251)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        rows,
    )

    assert job["status"] == "failed"
    assert job["processed_rows"] == 250
    assert job["issues_count"] == 250
    persisted = db.scalar(
        select(func.count()).select_from(ImportIssue).where(ImportIssue.job_id == job["id"])
    )
    assert persisted == 250


def test_import_does_not_overwrite_existing_destination(
    client, admin, import_staging_root, legacy_root, attachment_root, monkeypatch, db
):
    admin_login(client)
    customer = client.post(
        "/api/customers",
        json={"raw_house_number": "95", "block": "1", "full_name": "Collision"},
    ).json()
    (legacy_root / "collision.pdf").write_bytes(PDF_BYTES)

    fixed_id = uuid.UUID("11111111-1111-1111-1111-111111111111")
    destination = attachment_root / customer["id"] / f"{fixed_id}.pdf"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(b"pre-existing contents")
    monkeypatch.setattr(attachment_service.uuid, "uuid4", lambda: fixed_id)

    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        [["95", "1", "Collision", "C:\\LegacyDocs\\collision.pdf"]],
    )

    assert job["status"] == "completed"
    assert job["issues_count"] == 1
    assert destination.read_bytes() == b"pre-existing contents"
    assert db.scalar(select(func.count()).select_from(Attachment)) == 0
    assert all_attachment_files(attachment_root) == [destination]
