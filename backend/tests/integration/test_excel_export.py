from __future__ import annotations

import time
from io import BytesIO

from openpyxl import load_workbook

from app.models.attachment import Attachment
from app.models.customer import Customer
from app.services.house_number import house_number_sort_key
from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.attachment_data import PDF_BYTES, upload_files
from tests.helpers.scale_data import generate_records

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_export_contains_customers_and_documents(client, admin, attachment_root):
    admin_login(client)
    created = client.post(
        "/api/customers",
        json={
            "raw_house_number": "43 -- 6",
            "block": "1",
            "full_name": "Ali bin Ahmad",
            "phone": "123456",
            "location": "شارع الصناعة",
            "notes": "monthly",
            "extra_fields": {"unit": "A"},
        },
    ).json()
    client.post(
        "/api/customers",
        json={"raw_house_number": "44", "full_name": "Siti", "block": "1"},
    )
    upload = client.post(
        f"/api/customers/{created['id']}/attachments",
        files=upload_files(("receipt.pdf", PDF_BYTES, "application/pdf")),
        data={"label": "Rent receipt", "source_type": "upload"},
    ).json()
    attachment = upload["results"][0]["attachment"]

    response = client.get("/api/excel/export")
    workbook = load_workbook(BytesIO(response.content), read_only=True)

    customers_sheet = workbook["العملاء"]
    assert load_workbook(BytesIO(response.content))["العملاء"].sheet_view.rightToLeft is True
    rows = list(customers_sheet.iter_rows(values_only=True))
    assert rows[0] == (
        "البلوك",
        "رقم المنزل",
        "المالك",
        "الهاتف",
        "الموقع",
        "الملاحظات",
        "عدد المستندات",
        "unit",
    )
    assert rows[1][0] == "1"
    assert rows[1][1:7] == (
        "43-6",
        "Ali bin Ahmad",
        "123456",
        "شارع الصناعة",
        "monthly",
        1,
    )

    documents_sheet = workbook["المستندات"]
    doc_rows = list(documents_sheet.iter_rows(values_only=True))
    assert doc_rows[0] == (
        "رقم المنزل",
        "التسمية",
        "اسم الملف",
        "الحجم (بايت)",
        "المصدر",
        "وقت الرفع",
        "الرابط",
    )
    assert doc_rows[1][0] == "43-6"
    assert doc_rows[1][1] == "Rent receipt"
    assert doc_rows[1][6].endswith(f"/f/{attachment['public_token']}")


def test_export_writes_formula_like_values_as_literal_text(client, admin, attachment_root):
    admin_login(client)
    created = client.post(
        "/api/customers",
        json={
            "raw_house_number": "55",
            "block": "1",
            "full_name": "=1+1",
            "notes": '=HYPERLINK("http://example.invalid","demo")',
            "extra_fields": {"=bad": "=1+1"},
        },
    ).json()
    upload = client.post(
        f"/api/customers/{created['id']}/attachments",
        files=upload_files(("=1+1.pdf", PDF_BYTES, "application/pdf")),
        data={"label": "=1+1", "source_type": "upload"},
    ).json()
    assert upload["stored_count"] == 1

    response = client.get("/api/excel/export")
    assert response.status_code == 200
    workbook = load_workbook(BytesIO(response.content))

    customers_sheet = workbook["العملاء"]
    customer_rows = list(customers_sheet.iter_rows())
    header = [cell.value for cell in customer_rows[0]]
    row = next(cells for cells in customer_rows[1:] if cells[1].value == "55")

    bad_column = header.index("=bad")
    assert customer_rows[0][bad_column].data_type == "s"
    assert row[2].value == "=1+1"
    assert row[2].data_type == "s"
    assert row[5].value.startswith("=HYPERLINK")
    assert row[5].data_type == "s"
    assert row[bad_column].value == "=1+1"
    assert row[bad_column].data_type == "s"

    documents_sheet = workbook["المستندات"]
    document_rows = list(documents_sheet.iter_rows())
    document = next(cells for cells in document_rows[1:] if cells[2].value == "=1+1.pdf")
    assert document[1].value == "=1+1"
    assert document[1].data_type == "s"
    assert document[2].data_type == "s"

    for sheet in workbook.worksheets:
        for cells in sheet.iter_rows():
            for cell in cells:
                message = f"{sheet.title}!{cell.coordinate} is a formula: {cell.value!r}"
                assert cell.data_type != "f", message


def test_export_of_eight_thousand_customers_is_fast(db, admin):
    from app.config import get_settings
    from app.services.excel_export import build_export

    records = generate_records(8000)
    customers: list[Customer] = []
    for start in range(0, len(records), 1000):
        batch = records[start : start + 1000]
        created = [
            Customer(
                canonical_house_number=record.canonical_house_number,
                raw_house_number=record.raw_house_number,
                house_number_sort_key=house_number_sort_key(record.canonical_house_number),
                full_name=record.full_name,
                block="1",
                created_by=admin.id,
            )
            for record in batch
        ]
        db.add_all(created)
        db.commit()
        customers.extend(created)

    for index, customer in enumerate(customers[:1000]):
        db.add(
            Attachment(
                customer_id=customer.id,
                label="Document",
                original_filename=f"document-{index}.pdf",
                stored_path=f"{customer.id}/document-{index}.pdf",
                mime_type="application/pdf",
                file_size_bytes=1024,
                public_token=f"{index:043d}",
                source_type="upload",
                uploaded_by=admin.id,
            )
        )
    db.commit()

    started = time.monotonic()
    content, filename = build_export(db, get_settings())
    elapsed = time.monotonic() - started
    assert elapsed < 120, f"export took {elapsed:.1f}s"
    assert filename.endswith(".xlsx")
    workbook = load_workbook(BytesIO(content), read_only=True)
    assert len(list(workbook["العملاء"].iter_rows(values_only=True))) == 8001


def test_export_preserves_empty_values_order_and_hyperlink_style(client, admin, attachment_root):
    admin_login(client)
    with_docs = client.post(
        "/api/customers",
        json={
            "raw_house_number": "70",
            "block": "2",
            "full_name": "With Docs",
            "extra_fields": {"z": "last", "a": "first"},
        },
    ).json()
    client.post(
        "/api/customers",
        json={
            "raw_house_number": "69",
            "block": "1",
            "full_name": "No Docs",
            "extra_fields": {"a": "only"},
        },
    )
    upload = client.post(
        f"/api/customers/{with_docs['id']}/attachments",
        files=upload_files(("doc.pdf", PDF_BYTES, "application/pdf")),
        data={"label": "Doc", "source_type": "upload"},
    ).json()
    attachment = upload["results"][0]["attachment"]

    response = client.get("/api/excel/export")
    workbook = load_workbook(BytesIO(response.content))

    customers_sheet = workbook["العملاء"]
    rows = list(customers_sheet.iter_rows(values_only=True))
    assert rows[0] == (
        "البلوك",
        "رقم المنزل",
        "المالك",
        "الهاتف",
        "الموقع",
        "الملاحظات",
        "عدد المستندات",
        "a",
        "z",
    )
    assert len(rows) == 3
    assert rows[1][0:3] == ("1", "69", "No Docs")
    assert rows[1][6] == 0
    assert rows[1][7] == "only"
    assert rows[1][8] in (None, "")
    assert rows[2][0:3] == ("2", "70", "With Docs")
    assert rows[2][6] == 1
    assert rows[2][7:9] == ("first", "last")
    assert rows[2][3:6] == (None, None, None) or rows[2][3:6] == ("", "", "")

    documents_sheet = workbook["المستندات"]
    document_rows = list(documents_sheet.iter_rows(values_only=True))
    assert len(document_rows) == 2
    assert document_rows[1][0] == "70"
    assert document_rows[1][2] == "doc.pdf"
    link_cell = documents_sheet.cell(row=2, column=7)
    assert link_cell.hyperlink is not None
    assert link_cell.hyperlink.target.endswith(f"/f/{attachment['public_token']}")
    assert link_cell.style == "Hyperlink"
