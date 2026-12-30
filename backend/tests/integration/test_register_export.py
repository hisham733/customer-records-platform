from __future__ import annotations

from io import BytesIO

from openpyxl import load_workbook

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
HEADERS = [
    "الرقم",
    "الاســـــــــــــــــــــــم",
    "بلوك",
    "رقم المنزل",
    "الهاتف",
    "الموقع",
    "الملاحظات",
]


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def create(client, house, name, block="1", phone=None, location=None, notes=None, extra=None):
    payload = {
        "raw_house_number": house,
        "full_name": name,
        "block": block,
    }
    if phone is not None:
        payload["phone"] = phone
    if location is not None:
        payload["location"] = location
    if notes is not None:
        payload["notes"] = notes
    if extra is not None:
        payload["extra_fields"] = extra
    response = client.post("/api/customers", json=payload)
    assert response.status_code == 201, response.json()
    return response.json()


def test_register_export_matches_the_sample_format(client, admin):
    admin_login(client)
    create(client, "43-6", "Ali bin Ahmad", "1", "123456", "شارع الصناعة", "monthly")
    create(client, "44", "Siti", "2")

    response = client.get("/api/excel/export-register")
    assert response.status_code == 200, response.json()
    assert "register-" in response.headers["content-disposition"]

    workbook = load_workbook(BytesIO(response.content))
    assert workbook.sheetnames == ["البلوكات "]
    sheet = workbook.active
    assert sheet.sheet_view.rightToLeft is True
    assert sheet.sheet_view.showGridLines is True
    assert sheet.sheet_view.zoomScale == 55
    assert sheet.print_title_rows == "$1:$1"
    assert sheet.page_setup.orientation == "portrait"
    assert sheet.page_setup.fitToWidth == 1
    assert sheet.page_setup.fitToHeight == 1
    assert sheet.page_setup.paperSize == 9
    assert sheet.sheet_properties.tabColor.rgb.endswith("800080")

    assert [sheet.cell(1, column).value for column in range(1, 8)] == HEADERS
    assert [sheet.cell(row, 1).value for row in (2, 3)] == [1, 2]
    assert [sheet.cell(2, column).value for column in range(2, 8)] == [
        "Ali bin Ahmad",
        "1",
        "43-6",
        "123456",
        "شارع الصناعة",
        "monthly",
    ]

    assert sheet.row_dimensions[1].height == 35.25
    assert sheet.row_dimensions[2].height == 35.25
    assert sheet.column_dimensions["A"].width == 16.91
    assert sheet.column_dimensions["B"].width == 59.27
    assert sheet.column_dimensions["C"].width == 11.09
    assert sheet.column_dimensions["D"].width == 16.45
    assert sheet.column_dimensions["E"].width == 78.91
    assert sheet.column_dimensions["F"].width == 78.91
    assert sheet.column_dimensions["G"].width == 78.91

    header = sheet["A1"]
    assert header.font.name == "Arial"
    assert header.font.sz == 20
    assert header.font.bold is True
    assert header.font.color.rgb.endswith("FFFFFF")
    assert header.fill.fgColor.rgb.endswith("333F50")
    assert header.border.bottom.style == "thick"
    assert header.alignment.horizontal == "center"

    seq = sheet["A2"]
    assert seq.font.name == "Arabic Transparent"
    assert seq.font.color.rgb.endswith("FF0000")
    assert seq.fill.fgColor.rgb.endswith("FFFFFF")
    assert seq.border.bottom.style == "thin"
    assert sheet["B2"].font.name == "Arial"
    assert sheet["C2"].font.color.rgb.endswith("7030A0")
    assert sheet["D2"].font.color.rgb.endswith("C00000")
    assert sheet["D2"].number_format == "@"
    assert sheet["G2"].font.color.rgb.endswith("4472C4")


def test_register_export_supports_column_subsets_in_sample_order(client, admin):
    admin_login(client)
    create(client, "51", "Subset One", "1", "123456", "Location", "Notes")

    response = client.get(
        "/api/excel/export-register", params={"columns": "house,name,phone"}
    )
    assert response.status_code == 200, response.json()
    workbook = load_workbook(BytesIO(response.content))
    sheet = workbook.active

    assert [sheet.cell(1, column).value for column in range(1, 4)] == [
        HEADERS[1],
        HEADERS[3],
        HEADERS[4],
    ]
    assert [sheet.cell(2, column).value for column in range(1, 4)] == [
        "Subset One",
        "51",
        "123456",
    ]
    assert sheet.max_column == 3


def test_register_export_rejects_empty_or_unknown_columns(client, admin):
    admin_login(client)

    unknown = client.get(
        "/api/excel/export-register", params={"columns": "name,bogus"}
    )
    assert unknown.status_code == 422
    assert unknown.json()["code"] == "validation_error"

    empty = client.get("/api/excel/export-register", params={"columns": ""})
    assert empty.status_code == 422
    assert empty.json()["code"] == "validation_error"


def test_register_export_requires_permission_and_session(client, db):
    make_user(
        db,
        username="register-noexport",
        password="no-export-pass-1",
        permissions=["customers.view"],
    )
    assert login(client, "register-noexport", "no-export-pass-1").status_code == 200
    response = client.get("/api/excel/export-register")
    assert response.status_code == 403
    assert response.json()["context"]["missing_permission"] == "excel.export"


def test_register_export_requires_a_session(client):
    assert client.get("/api/excel/export-register").status_code == 401


def test_register_export_writes_formula_like_values_as_text(client, admin):
    admin_login(client)
    create(
        client,
        "56",
        "=1+1",
        "1",
        notes='=HYPERLINK("http://example.invalid","demo")',
    )

    response = client.get("/api/excel/export-register")
    workbook = load_workbook(BytesIO(response.content))
    sheet = workbook.active
    name_cell = sheet["B2"]
    notes_cell = sheet["G2"]
    assert name_cell.value == "=1+1"
    assert name_cell.data_type == "s"
    assert notes_cell.data_type == "s"


def test_register_export_reimports_without_sequence_or_extra_pollution(
    client, admin, import_staging_root
):
    admin_login(client)
    first = create(
        client,
        "61",
        "Reimport One",
        "1",
        notes="note",
        extra={"unit": "A"},
    )
    second = create(client, "62", "Reimport Two", "2")

    exported = client.get("/api/excel/export-register")
    assert exported.status_code == 200

    response = client.post(
        "/api/excel/import",
        files={"file": ("register.xlsx", exported.content, XLSX)},
    )
    assert response.status_code == 202, response.json()
    job = client.get(f"/api/excel/jobs/{response.json()['job']['id']}").json()
    assert job["status"] == "completed"
    assert job["created_count"] == 0
    assert job["updated_count"] == 2

    refreshed = client.get(f"/api/customers/{first['id']}").json()
    assert refreshed["full_name"] == "Reimport One"
    assert refreshed["block"] == "1"
    assert refreshed["notes"] == "note"
    assert refreshed["extra_fields"] == {"unit": "A"}
    assert "الرقم" not in refreshed["extra_fields"]

    other = client.get(f"/api/customers/{second['id']}").json()
    assert other["full_name"] == "Reimport Two"
    assert other["block"] == "2"


def test_register_export_of_eight_thousand_customers_is_fast(db, admin):
    import time

    from app.models.customer import Customer
    from app.services.excel_export import build_register_export
    from app.services.house_number import house_number_sort_key
    from tests.helpers.scale_data import generate_records

    records = generate_records(8000)
    for start in range(0, len(records), 1000):
        batch = records[start : start + 1000]
        db.add_all(
            [
                Customer(
                    canonical_house_number=record.canonical_house_number,
                    raw_house_number=record.raw_house_number,
                    house_number_sort_key=house_number_sort_key(
                        record.canonical_house_number
                    ),
                    full_name=record.full_name,
                    block="1",
                    created_by=admin.id,
                )
                for record in batch
            ]
        )
        db.commit()

    started = time.monotonic()
    content, filename = build_register_export(db)
    elapsed = time.monotonic() - started
    assert elapsed < 120, f"register export took {elapsed:.1f}s"
    assert filename.startswith("register-")
    workbook = load_workbook(BytesIO(content), read_only=True)
    assert len(list(workbook["البلوكات "].iter_rows(values_only=True))) == 8001
