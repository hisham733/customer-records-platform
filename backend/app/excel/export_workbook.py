from __future__ import annotations

from io import BytesIO

from openpyxl import Workbook

CUSTOMER_HEADERS = [
    "البلوك",
    "رقم المنزل",
    "المالك",
    "الهاتف",
    "الموقع",
    "الملاحظات",
    "عدد المستندات",
]
DOCUMENT_HEADERS = [
    "رقم المنزل",
    "التسمية",
    "اسم الملف",
    "الحجم (بايت)",
    "المصدر",
    "وقت الرفع",
    "الرابط",
]


def _append_literal_row(sheet, values, row_index: int) -> None:
    for column_index, value in enumerate(values, start=1):
        cell = sheet.cell(row=row_index, column=column_index, value=value)
        if cell.data_type == "f" and isinstance(cell.value, str):
            cell.data_type = "s"


def build_customers_workbook(customers, attachments_by_customer, public_base_url: str) -> bytes:
    extra_keys = sorted(
        {key for customer in customers for key in (customer.extra_fields or {})}
    )

    workbook = Workbook()
    customer_sheet = workbook.active
    customer_sheet.title = "العملاء"
    customer_sheet.sheet_view.rightToLeft = True
    _append_literal_row(customer_sheet, CUSTOMER_HEADERS + extra_keys, 1)

    customer_row = 2
    for customer in customers:
        extras = customer.extra_fields or {}
        _append_literal_row(
            customer_sheet,
            [
                customer.block or "",
                customer.canonical_house_number,
                customer.full_name,
                customer.phone or "",
                customer.location or "",
                customer.notes or "",
                len(attachments_by_customer.get(customer.id, [])),
                *[extras.get(key, "") for key in extra_keys],
            ],
            customer_row,
        )
        customer_row += 1

    document_sheet = workbook.create_sheet("المستندات")
    document_sheet.sheet_view.rightToLeft = True
    _append_literal_row(document_sheet, DOCUMENT_HEADERS, 1)
    document_row = 2
    for customer in customers:
        for attachment in attachments_by_customer.get(customer.id, []):
            link = f"{public_base_url}/f/{attachment.public_token}"
            _append_literal_row(
                document_sheet,
                [
                    customer.canonical_house_number,
                    attachment.label or "",
                    attachment.original_filename,
                    attachment.file_size_bytes,
                    attachment.source_type,
                    attachment.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                    link,
                ],
                document_row,
            )
            link_cell = document_sheet.cell(row=document_row, column=7)
            link_cell.hyperlink = link
            link_cell.style = "Hyperlink"
            document_row += 1

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
