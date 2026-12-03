from __future__ import annotations

from io import BytesIO

from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy import select

from app.excel import legacy_ingestion
from app.models.import_issue import ImportIssue
from app.services.file_types import MAX_FILE_SIZE
from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.attachment_data import DOCX_BYTES, PDF_BYTES, sized_pdf

pytestmark = requires_db

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def workbook_bytes(headers, rows) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def run_import(client, headers, rows) -> dict:
    response = client.post(
        "/api/excel/import",
        files={"file": ("legacy.xlsx", workbook_bytes(headers, rows), XLSX)},
    )
    assert response.status_code == 202, response.json()
    job_id = response.json()["job"]["id"]
    return client.get(f"/api/excel/jobs/{job_id}").json()


def issues_for(db, job_id):
    return list(
        db.execute(select(ImportIssue).where(ImportIssue.job_id == job_id)).scalars()
    )


def test_valid_files_are_copied_labelled_and_linked(
    client, db, admin, import_staging_root, legacy_root, attachment_root
):
    admin_login(client)
    (legacy_root / "rent").mkdir()
    (legacy_root / "rent" / "ali.pdf").write_bytes(PDF_BYTES)

    job = run_import(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment Rent Receipt"],
        [["60", "1", "Ali", "C:\\LegacyDocs\\rent\\ali.pdf"]],
    )
    assert job["status"] == "completed"
    assert job["files_ingested_count"] == 1

    customer = client.get("/api/customers?q=60").json()["items"][0]
    items = client.get(f"/api/customers/{customer['id']}/attachments").json()["items"]
    assert len(items) == 1
    attachment = items[0]
    assert attachment["source_type"] == "excel_import"
    assert attachment["label"] == "Attachment Rent Receipt"

    anonymous = TestClient(client.app)
    with anonymous:
        response = anonymous.get(f"/f/{attachment['public_token']}")
        assert response.status_code == 200
        assert response.content == PDF_BYTES


def test_file_uri_and_generic_header_label(
    client, db, admin, import_staging_root, legacy_root, attachment_root
):
    admin_login(client)
    (legacy_root / "contract.docx").write_bytes(DOCX_BYTES)
    job = run_import(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        [["61", "1", "Siti", "file:///C:/LegacyDocs/contract.docx"]],
    )
    assert job["files_ingested_count"] == 1
    customer = client.get("/api/customers?q=61").json()["items"][0]
    attachment = client.get(f"/api/customers/{customer['id']}/attachments").json()["items"][0]
    assert attachment["label"] == "contract"


def test_issue_matrix_and_system_links(
    client, db, admin, import_staging_root, legacy_root, attachment_root
):
    admin_login(client)
    (legacy_root / "bad.txt").write_bytes(b"hello")
    (legacy_root / "empty.pdf").write_bytes(b"")
    (legacy_root / "folder").mkdir()

    job = run_import(
        client,
        [
            "Raw House Number",
            "Block",
            "Full Name",
            "Attachment 1",
            "Attachment 2",
            "Attachment 3",
            "Attachment 4",
            "Attachment 5",
            "Attachment 6",
            "Attachment 7",
        ],
        [
            [
                "70",
                "1",
                "Issues",
                "C:\\LegacyDocs\\missing.pdf",
                "C:\\Other\\unmapped.pdf",
                "C:\\LegacyDocs\\..\\secret.pdf",
                "C:\\LegacyDocs\\folder",
                "C:\\LegacyDocs\\bad.txt",
                "C:\\LegacyDocs\\empty.pdf",
                "https://testserver/f/abc",
            ]
        ],
    )
    assert job["status"] == "completed"
    assert job["created_count"] == 1
    assert job["files_ingested_count"] == 0
    found = {issue.issue_type for issue in issues_for(db, job["id"])}
    assert found == {
        "missing_file",
        "unmapped_path",
        "unsafe_path",
        "directory_reference",
        "file_type_not_allowed",
        "empty_file",
    }
    assert job["issues_count"] == 6


def test_thirty_megabyte_boundary(
    client, db, admin, import_staging_root, legacy_root, attachment_root
):
    admin_login(client)
    exact = legacy_root / "exact.pdf"
    over = legacy_root / "over.pdf"
    exact.write_bytes(sized_pdf(MAX_FILE_SIZE))
    over.write_bytes(sized_pdf(MAX_FILE_SIZE + 1))

    job = run_import(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1", "Attachment 2"],
        [["80", "1", "Boundary", "C:\\LegacyDocs\\exact.pdf", "C:\\LegacyDocs\\over.pdf"]],
    )
    assert job["files_ingested_count"] == 1
    kinds = {issue.issue_type for issue in issues_for(db, job["id"])}
    assert kinds == {"file_too_large"}


def test_duplicate_within_job_and_copy_again_later(
    client, db, admin, import_staging_root, legacy_root, attachment_root
):
    admin_login(client)
    (legacy_root / "receipt.pdf").write_bytes(PDF_BYTES)

    first = run_import(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1", "Attachment 2"],
        [["90", "1", "Repeat", "C:\\LegacyDocs\\receipt.pdf", "C:\\LegacyDocs\\receipt.pdf"]],
    )
    assert first["files_ingested_count"] == 1
    assert {issue.issue_type for issue in issues_for(db, first["id"])} == {"duplicate_file"}

    customer = client.get("/api/customers?q=90").json()["items"][0]
    assert len(client.get(f"/api/customers/{customer['id']}/attachments").json()["items"]) == 1

    second = run_import(
        client,
        ["Raw House Number", "Block", "Full Name", "Attachment 1"],
        [["90", "1", "", "C:\\LegacyDocs\\receipt.pdf"]],
    )
    assert second["files_ingested_count"] == 1
    items = client.get(f"/api/customers/{customer['id']}/attachments").json()["items"]
    assert len(items) == 2


def test_copy_failure_is_recorded(
    db, admin, legacy_root, attachment_root, monkeypatch
):
    (legacy_root / "receipt.pdf").write_bytes(PDF_BYTES)
    from app.config import get_settings
    from app.models.customer import Customer
    from app.services.house_number import house_number_sort_key

    customer = Customer(
        canonical_house_number="95",
        raw_house_number="95",
        block="1",
        block_sort_key="A000000000001|1",
        house_number_sort_key=house_number_sort_key("95"),
        full_name="Copy Fail",
        created_by=admin.id,
    )
    db.add(customer)
    db.commit()
    db.refresh(customer)

    def explode(*args, **kwargs):
        raise RuntimeError("storage down")

    monkeypatch.setattr(legacy_ingestion, "store_imported_file", explode)
    attachment, issue = legacy_ingestion.ingest_legacy_file(
        db,
        customer=customer,
        source_path=legacy_root / "receipt.pdf",
        header="Attachment 1",
        uploader_id=admin.id,
        settings=get_settings(),
    )
    assert attachment is None
    assert issue == ("copy_failed", "The document could not be copied into storage.")
