from __future__ import annotations

import uuid

from openpyxl import Workbook

from app.models.import_job import ImportJob
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def workbook_bytes(headers: list[str], rows: list[list]) -> bytes:
    from io import BytesIO

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def upload(client, content: bytes, filename="customers.xlsx"):
    return client.post(
        "/api/excel/import",
        files={"file": (filename, content, XLSX)},
    )


def test_import_creates_a_job_and_processes_it(client, admin, import_staging_root):
    admin_login(client)
    content = workbook_bytes(["Raw House Number", "Block", "Full Name"], [["41", "1", "Ali"]])
    response = upload(client, content)
    assert response.status_code == 202, response.json()
    job_id = response.json()["job"]["id"]

    detail = client.get(f"/api/excel/jobs/{job_id}")
    assert detail.status_code == 200
    body = detail.json()
    assert body["status"] == "completed"
    assert body["total_rows"] == 1
    assert body["created_count"] == 1

    listing = client.get("/api/excel/jobs")
    assert listing.status_code == 200
    assert listing.json()["items"][0]["id"] == job_id


def test_not_xlsx_is_refused(client, admin, import_staging_root):
    admin_login(client)
    response = upload(client, b"not a zip", "customers.xls")
    assert response.status_code == 422
    assert response.json()["code"] == "not_xlsx"

    bad_content = upload(client, b"not a zip", "customers.xlsx")
    assert bad_content.status_code == 422
    assert bad_content.json()["code"] == "not_xlsx"


def test_missing_house_number_column_is_refused(client, admin, import_staging_root):
    admin_login(client)
    content = workbook_bytes(["Name", "Notes"], [["Ali", "x"]])
    response = upload(client, content)
    assert response.status_code == 422
    assert response.json()["code"] == "missing_columns"


def test_second_active_job_is_refused(client, db, admin, import_staging_root):
    admin_login(client)
    db.add(
        ImportJob(
            id=uuid.uuid4(),
            filename="running.xlsx",
            stored_path=f"{uuid.uuid4()}/workbook.xlsx",
            status="running",
            total_rows=1,
            processed_rows=0,
            created_by=admin.id,
        )
    )
    db.commit()

    content = workbook_bytes(["Raw House Number", "Block", "Full Name"], [["41", "1", "Ali"]])
    response = upload(client, content)
    assert response.status_code == 409
    assert response.json()["code"] == "import_already_running"


def test_import_permission_is_enforced(client, db, import_staging_root):
    make_user(db, username="noimport", password="no-import-pass-1", permissions=["customers.view"])
    assert login(client, "noimport", "no-import-pass-1").status_code == 200

    content = workbook_bytes(["Raw House Number", "Block", "Full Name"], [["41", "1", "Ali"]])
    response = upload(client, content)
    assert response.status_code == 403
    assert response.json()["context"]["missing_permission"] == "excel.import"

    assert client.get("/api/excel/jobs").status_code == 403
