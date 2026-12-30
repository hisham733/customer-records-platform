from __future__ import annotations

import uuid
from io import BytesIO

from openpyxl import load_workbook

from app.messages_ar import issue_label, issue_message
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def workbook_bytes(headers, rows) -> bytes:
    from openpyxl import Workbook

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def create_job_with_issues(client) -> dict:
    response = client.post(
        "/api/excel/import",
        files={
            "file": (
                "issue.xlsx",
                workbook_bytes(
                    ["Raw House Number", "Block", "Full Name"],
                    [
                        ["", "1", "Missing House"],
                        ["41", "1", "Ali"],
                        ["41-1", "1", "Duplicate One"],
                        ["41 -- 1", "1", "Duplicate Two"],
                    ],
                ),
                XLSX,
            )
        },
    )
    assert response.status_code == 202, response.json()
    return client.get(f"/api/excel/jobs/{response.json()['job']['id']}").json()


def test_issues_are_listed_filtered_and_paginated(client, admin, import_staging_root):
    admin_login(client)
    job = create_job_with_issues(client)
    assert job["issues_count"] == 2

    listing = client.get(f"/api/excel/jobs/{job['id']}/issues")
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] == 2
    assert [item["row_number"] for item in body["items"]] == [2, 5]

    filtered = client.get(f"/api/excel/jobs/{job['id']}/issues?type=duplicate_row")
    assert filtered.json()["total"] == 1
    assert filtered.json()["items"][0]["block"] == "1"

    paged = client.get(f"/api/excel/jobs/{job['id']}/issues?page=2&page_size=1")
    assert paged.json()["items"][0]["row_number"] == 5


def test_report_matches_the_screen(client, admin, import_staging_root):
    admin_login(client)
    job = create_job_with_issues(client)
    screen = client.get(f"/api/excel/jobs/{job['id']}/issues?page_size=200").json()["items"]

    response = client.get(f"/api/excel/jobs/{job['id']}/report.xlsx")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    workbook = load_workbook(BytesIO(response.content), read_only=True)
    rows = list(workbook["المشكلات"].iter_rows(values_only=True))
    assert rows[0] == ("الصف", "البلوك", "رقم المنزل", "النوع", "القيمة", "الرسالة")
    assert len(rows) - 1 == len(screen)
    assert rows[1][0] == screen[0]["row_number"]
    assert rows[1][3] == issue_label(screen[0]["issue_code"] or screen[0]["issue_type"])
    assert rows[1][5] == issue_message(
        screen[0]["issue_code"] or screen[0]["issue_type"], screen[0]["message"]
    )


def test_unknown_job_is_not_found(client, admin):
    admin_login(client)
    unknown = uuid.uuid4()
    assert client.get(f"/api/excel/jobs/{unknown}/issues").status_code == 404
    assert client.get(f"/api/excel/jobs/{unknown}/report.xlsx").status_code == 404


def test_reports_require_import_permission(client, db, admin, import_staging_root):
    admin_login(client)
    job = create_job_with_issues(client)

    make_user(db, username="noreport", password="no-report-pass-1", permissions=["customers.view"])
    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "noreport", "no-report-pass-1").status_code == 200

    assert client.get(f"/api/excel/jobs/{job['id']}/issues").status_code == 403
    assert client.get(f"/api/excel/jobs/{job['id']}/report.xlsx").status_code == 403


def test_issue_groups_show_specific_reasons_and_rows(client, admin, import_staging_root):
    admin_login(client)
    client.post(
        "/api/customers",
        json={"raw_house_number": "99", "full_name": "Seed Customer", "block": "9"},
    )
    response = client.post(
        "/api/excel/import",
        files={
            "file": (
                "groups.xlsx",
                workbook_bytes(
                    ["Raw House Number", "Block", "Full Name", "Phone"],
                    [
                        ["", "1", "Missing House", ""],
                        ["41", "1", "", ""],
                        ["42", "1", "", ""],
                        ["43", "1", "Bad Phone", "0123"],
                        ["44", "1A", "Bad Block", ""],
                        ["45", "1", "Valid", ""],
                        ["45", "1", "Duplicate", ""],
                    ],
                ),
                XLSX,
            )
        },
    )
    assert response.status_code == 202, response.json()
    job = client.get(f"/api/excel/jobs/{response.json()['job']['id']}").json()
    assert job["issues_count"] == 6

    groups_response = client.get(f"/api/excel/jobs/{job['id']}/issue-groups")
    assert groups_response.status_code == 200
    groups = {group["code"]: group for group in groups_response.json()["groups"]}
    assert groups["missing_name"]["rows"] == [3, 4]
    assert groups["missing_house"]["rows"] == [2]
    assert groups["invalid_phone"]["rows"] == [5]
    assert groups["invalid_block"]["rows"] == [6]
    assert groups["duplicate_house_in_file"]["rows"] == [8]

    report = client.get(f"/api/excel/jobs/{job['id']}/report.xlsx")
    workbook = load_workbook(BytesIO(report.content), read_only=True)
    summary = list(workbook["ملخص المشكلات"].iter_rows(values_only=True))
    by_code = {row[0]: row for row in summary[1:]}
    assert by_code["missing_name"][2] == 2
    assert by_code["missing_name"][3] == "3, 4"
