from __future__ import annotations

import uuid
from io import BytesIO

from openpyxl import load_workbook

from tests.conftest import ADMIN_PASSWORD, login, requires_db

pytestmark = requires_db

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_report_contains_every_recorded_issue(client, db, admin, import_staging_root):
    from openpyxl import Workbook

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(["Raw House Number", "Block", "Full Name"])
    sheet.append(["", "1", "No House"])
    sheet.append(["41", "1", "Ali"])
    sheet.append(["41-1", "1", "Sub"])
    sheet.append(["41--1", "1", "Duplicate"])
    buffer = BytesIO()
    workbook.save(buffer)

    admin_login(client)
    response = client.post(
        "/api/excel/import",
        files={"file": ("content.xlsx", buffer.getvalue(), XLSX)},
    )
    job_id = response.json()["job"]["id"]

    from sqlalchemy import select

    from app.models.import_issue import ImportIssue

    db_issues = list(
        db.execute(select(ImportIssue).where(ImportIssue.job_id == uuid.UUID(job_id))).scalars()
    )
    assert len(db_issues) == 2

    report = client.get(f"/api/excel/jobs/{job_id}/report.xlsx")
    workbook = load_workbook(BytesIO(report.content), read_only=True)
    rows = list(workbook["المشكلات"].iter_rows(values_only=True))
    assert len(rows) - 1 == len(db_issues)
    reported_rows = {row[0] for row in rows[1:]}
    assert reported_rows == {issue.row_number for issue in db_issues}
