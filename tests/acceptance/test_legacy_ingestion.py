from __future__ import annotations

import shutil
import uuid
from io import BytesIO

import pytest
from openpyxl import Workbook

from .helpers import data_root, login_admin, require_stack, wait_job

pytestmark = pytest.mark.acceptance

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"


def test_legacy_files_are_imported_and_missing_ones_reported():
    require_stack()
    admin = login_admin()
    suffix = uuid.uuid4().hex[:8]
    folder = data_root() / "legacy-import" / "acceptance"
    folder.mkdir(parents=True, exist_ok=True)
    filename = f"sample-{suffix}.pdf"
    (folder / filename).write_bytes(PDF)

    house = f"L{suffix}"
    missing_house = f"M{suffix}"
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(["Raw House Number", "Full Name", "Attachment 1"])
    sheet.append([house, "Legacy Owner", f"C:\\LegacyDocs\\acceptance\\{filename}"])
    sheet.append([missing_house, "Missing Owner", "C:\\LegacyDocs\\acceptance\\nope.pdf"])
    buffer = BytesIO()
    workbook.save(buffer)

    try:
        status, body = admin.post_multipart(
            "/api/excel/import", {}, [("file", "legacy.xlsx", buffer.getvalue(), XLSX)]
        )
        assert status == 202, body
        job = wait_job(admin, body["job"]["id"])
        assert job["status"] == "completed", job
        assert job["files_ingested_count"] == 1
        assert job["issues_count"] == 1

        customers = admin.get(f"/api/customers?q={house}")[1]["items"]
        attachments = admin.get(f"/api/customers/{customers[0]['id']}/attachments")[1]["items"]
        assert len(attachments) == 1
        assert attachments[0]["source_type"] == "excel_import"
        assert attachments[0]["label"] == "sample-" + suffix
    finally:
        for value in (house, missing_house):
            for customer in admin.get(f"/api/customers?q={value}")[1]["items"]:
                admin.delete(f"/api/customers/{customer['id']}")
        shutil.rmtree(folder, ignore_errors=True)
