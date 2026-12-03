from __future__ import annotations

import uuid
from io import BytesIO

import pytest
from openpyxl import Workbook, load_workbook

from .helpers import ApiSession, login_admin, require_stack, wait_job

pytestmark = pytest.mark.acceptance

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def test_report_matches_issues_and_is_permission_scoped():
    require_stack()
    admin = login_admin()
    house = f"R{uuid.uuid4().hex[:6]}"
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(["Raw House Number", "Full Name"])
    sheet.append(["", "No House"])
    sheet.append([house, "Report Owner"])
    buffer = BytesIO()
    workbook.save(buffer)

    status, body = admin.post_multipart(
        "/api/excel/import", {}, [("file", "report.xlsx", buffer.getvalue(), XLSX)]
    )
    assert status == 202, body
    job = wait_job(admin, body["job"]["id"])
    try:
        issues = admin.get(f"/api/excel/jobs/{job['id']}/issues")[1]["items"]
        report_status, content, _headers = admin.get_raw(
            f"/api/excel/jobs/{job['id']}/report.xlsx"
        )
        assert report_status == 200
        workbook_out = load_workbook(BytesIO(content), read_only=True)
        rows = list(workbook_out["المشكلات"].iter_rows(values_only=True))
        assert len(rows) - 1 == len(issues)
        assert rows[0] == ("الصف", "السكن", "النوع", "القيمة", "الرسالة")

        username = f"noimport{uuid.uuid4().hex[:6]}"
        status, created = admin.post(
            "/api/users",
            {
                "username": username,
                "full_name": "No Import",
                "role": "user",
                "permissions": ["customers.view"],
                "password": "no-import-pass-123",
            },
        )
        assert status == 201, created
        limited = ApiSession()
        login_status, _ = limited.post(
            "/api/auth/login", {"username": username, "password": "no-import-pass-123"}
        )
        assert login_status == 200
        assert limited.get("/api/excel/jobs")[0] == 403
        admin.delete(f"/api/users/{created['id']}")
    finally:
        for customer in admin.get(f"/api/customers?q={house}")[1]["items"]:
            admin.delete(f"/api/customers/{customer['id']}")
