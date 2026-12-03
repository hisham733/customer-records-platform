from __future__ import annotations

import uuid
from io import BytesIO

import pytest
from openpyxl import Workbook

from .helpers import login_admin, require_stack, wait_job

pytestmark = pytest.mark.acceptance

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def workbook_bytes(rows) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(["Raw House Number", "Full Name", "Notes"])
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def test_import_creates_and_updates_customers():
    require_stack()
    admin = login_admin()
    house = f"I{uuid.uuid4().hex[:6]}"
    content = workbook_bytes([[house, "Import Tester", "first"], [house, "Import Tester", ""]])

    status, body = admin.post_multipart(
        "/api/excel/import",
        {},
        [("file", "acceptance.xlsx", content, XLSX)],
    )
    assert status == 202, body
    job = wait_job(admin, body["job"]["id"])
    try:
        assert job["status"] == "completed", job
        assert job["total_rows"] == 2
        assert job["created_count"] == 1
        assert job["issues_count"] == 1

        customers = admin.get(f"/api/customers?q={house}")[1]["items"]
        assert len(customers) == 1
        assert customers[0]["full_name"] == "Import Tester"
        assert customers[0]["notes"] == "first"
    finally:
        customers = admin.get(f"/api/customers?q={house}")[1]["items"]
        for customer in customers:
            admin.delete(f"/api/customers/{customer['id']}")
