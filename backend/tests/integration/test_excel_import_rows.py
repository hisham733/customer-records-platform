from __future__ import annotations

from io import BytesIO

from openpyxl import Workbook

from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.attachment_data import PDF_BYTES, upload_files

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


def import_rows(client, headers, rows) -> dict:
    response = client.post(
        "/api/excel/import",
        files={"file": ("customers.xlsx", workbook_bytes(headers, rows), XLSX)},
    )
    assert response.status_code == 202, response.json()
    return client.get(f"/api/excel/jobs/{response.json()['job']['id']}").json()


def test_upsert_blank_fields_duplicates_and_invalid_rows(
    client, admin, import_staging_root, attachment_root
):
    admin_login(client)
    existing = client.post(
        "/api/customers",
        json={"raw_house_number": "40", "full_name": "Old Name", "block": "1", "notes": "old note"},
    ).json()
    client.post(
        f"/api/customers/{existing['id']}/attachments",
        files=upload_files(("keep.pdf", PDF_BYTES, "application/pdf")),
        data={"source_type": "upload"},
    )

    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Notes", "Unit", "Attachment 1"],
        [
            ["41", "1", "Ali", "new note", "A", ""],
            ["40", "1", "New Name", "", "B", ""],
            ["41 -- 1", "1", "Sub One", "", "", ""],
            ["42", "1", "", "", "", ""],
            ["41-1", "1", "Duplicate", "", "", ""],
            ["44--6", "2", "Siti", "", "", ""],
        ],
    )

    assert job["status"] == "completed"
    assert job["total_rows"] == 6
    assert job["created_count"] == 3
    assert job["updated_count"] == 1
    assert job["issues_count"] == 2

    updated = client.get(f"/api/customers/{existing['id']}").json()
    assert updated["full_name"] == "New Name"
    assert updated["notes"] == "old note"
    assert updated["extra_fields"] == {"Unit": "B"}
    attachments = client.get(f"/api/customers/{existing['id']}/attachments").json()["items"]
    assert len(attachments) == 1

    created = client.get("/api/customers?q=41-1").json()["items"][0]
    assert created["full_name"] == "Sub One"


def test_attachment_only_row_keeps_existing_fields(
    client, admin, import_staging_root, attachment_root
):
    admin_login(client)
    existing = client.post(
        "/api/customers",
        json={"raw_house_number": "50", "full_name": "Keep Me", "block": "1", "notes": "keep"},
    ).json()

    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name", "Notes"],
        [["50", "1", "", ""]],
    )
    assert job["status"] == "completed"
    assert job["updated_count"] == 1
    unchanged = client.get(f"/api/customers/{existing['id']}").json()
    assert unchanged["full_name"] == "Keep Me"
    assert unchanged["notes"] == "keep"


def test_eight_thousand_rows_with_mixed_outcomes(client, admin, import_staging_root):
    admin_login(client)
    rows: list[list] = []
    for index in range(1, 7851):
        rows.append([str(index), "1", f"Resident {index}"])
    for _ in range(100):
        rows.append(["1", "1", "Duplicate Row"])
    for _ in range(50):
        rows.append(["", "1", "Missing House"])

    job = import_rows(client, ["Raw House Number", "Block", "Full Name"], rows)
    assert job["status"] == "completed"
    assert job["total_rows"] == 8000
    assert job["created_count"] == 7850
    assert job["issues_count"] == 150
    assert job["processed_rows"] == 8000


def test_arabic_headers_import_block_and_search(client, admin, import_staging_root):
    admin_login(client)
    job = import_rows(
        client,
        ["السكن", "الاسم", "البلوك", "ملاحظات"],
        [["43 -- 6", "أحمد علي", "1", "ملاحظة خاصة"]],
    )
    assert job["status"] == "completed"
    assert job["created_count"] == 1

    for query in ("احمد", "1", "43-6", "ملاحظة"):
        items = client.get("/api/customers", params={"q": query}).json()["items"]
        assert len(items) == 1, query
        assert items[0]["block"] == "1"
        assert items[0]["canonical_house_number"] == "43-6"


def test_import_leading_zero_house_updates_the_existing_customer(
    client, admin, import_staging_root
):
    admin_login(client)
    existing = client.post(
        "/api/customers",
        json={"raw_house_number": "43-6", "full_name": "Ali", "block": "1"},
    ).json()

    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["043-06", "1", "Ali Updated"]],
    )
    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 1

    refreshed = client.get(f"/api/customers/{existing['id']}").json()
    assert refreshed["canonical_house_number"] == "43-6"
    assert refreshed["full_name"] == "Ali Updated"
    assert client.get("/api/customers").json()["total"] == 1


def test_reimporting_the_arabic_export_updates_instead_of_duplicating(
    client, admin, attachment_root, import_staging_root
):
    admin_login(client)
    created = client.post(
        "/api/customers",
        json={
            "raw_house_number": "43 -- 6",
            "full_name": "أحمد علي",
            "block": "1",
            "notes": "ملاحظة",
        },
    ).json()

    exported = client.get("/api/excel/export")
    assert exported.status_code == 200
    response = client.post(
        "/api/excel/import",
        files={
            "file": (
                "arabic-export.xlsx",
                exported.content,
                XLSX,
            )
        },
    )
    assert response.status_code == 202, response.json()
    job = client.get(f"/api/excel/jobs/{response.json()['job']['id']}").json()
    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 1

    refreshed = client.get(f"/api/customers/{created['id']}").json()
    assert refreshed["full_name"] == "أحمد علي"
    assert refreshed["block"] == "1"
    assert refreshed["notes"] == "ملاحظة"


def test_import_maps_phone_and_location_columns(client, admin, import_staging_root):
    admin_login(client)
    job = import_rows(
        client,
        ["السكن", "الاسم", "البلوك", "الهاتف", "الموقع", "ملاحظات", "Unit"],
        [["81", "صالح", "2", "123456789", "حي الصفا", "ملاحظة", "A"]],
    )
    assert job["status"] == "completed"
    assert job["created_count"] == 1

    item = client.get("/api/customers", params={"house": "81"}).json()["items"][0]
    assert item["phone"] == "123456789"
    assert item["location"] == "حي الصفا"
    assert item["extra_fields"] == {"Unit": "A"}

    updated = import_rows(
        client,
        ["السكن", "الاسم", "البلوك", "الهاتف", "الموقع", "Unit"],
        [["81", "صالح", "2", "12345678", "", ""]],
    )
    assert updated["updated_count"] == 1
    refreshed = client.get("/api/customers", params={"house": "81"}).json()["items"][0]
    assert refreshed["phone"] == "12345678"
    assert refreshed["location"] == "حي الصفا"
    assert refreshed["extra_fields"] == {"Unit": "A"}


def test_first_import_replaces_blank_name_with_unknown(
    client, admin, db, import_staging_root
):
    from sqlalchemy import select

    from app.models.customer import Customer
    from app.models.owner_history import CustomerOwnerHistory

    admin_login(client)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["71", "1", ""], ["72", "1", "Named Owner"]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 2
    assert job["updated_count"] == 0
    assert job["issues_count"] == 0

    unknown = client.get("/api/customers", params={"house": "71"}).json()["items"][0]
    named = client.get("/api/customers", params={"house": "72"}).json()["items"][0]
    assert unknown["full_name"] == "غير معروف"
    assert named["full_name"] == "Named Owner"

    entries = (
        db.execute(
            select(CustomerOwnerHistory).where(
                CustomerOwnerHistory.customer_id == unknown["id"]
            )
        )
        .scalars()
        .all()
    )
    assert len(entries) == 1
    assert entries[0].owner_name == "غير معروف"
    assert entries[0].action == "initial"


def test_blank_name_is_still_skipped_when_registry_has_data(
    client, admin, import_staging_root
):
    admin_login(client)
    client.post(
        "/api/customers",
        json={"raw_house_number": "90", "full_name": "Existing", "block": "9"},
    )

    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["73", "1", ""]],
    )

    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 0
    assert job["issues_count"] == 1
    assert client.get("/api/customers", params={"house": "73"}).json()["total"] == 0

    issues = client.get(f"/api/excel/jobs/{job['id']}/issues").json()["items"]
    assert issues[0]["issue_code"] == "missing_name"


def test_import_accepts_spaces_between_hyphens_in_house_number(
    client, admin, import_staging_root
):
    admin_login(client)
    job = import_rows(
        client,
        ["Raw House Number", "Block", "Full Name"],
        [["90- -1", "1", "Space Hyphen"]],
    )
    assert job["status"] == "completed"
    assert job["created_count"] == 1
    assert job["issues_count"] == 0

    created = client.get("/api/customers", params={"house": "90-1"}).json()["items"][0]
    assert created["canonical_house_number"] == "90-1"
    assert created["full_name"] == "Space Hyphen"
