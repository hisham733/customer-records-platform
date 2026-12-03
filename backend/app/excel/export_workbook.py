from __future__ import annotations

from io import BytesIO

from openpyxl import Workbook

CUSTOMER_HEADERS = [
    "البلوك",
    "السكن",
    "المالك",
    "الهاتف",
    "الموقع",
    "الملاحظات",
    "عدد المستندات",
]
DOCUMENT_HEADERS = [
    "السكن",
    "التسمية",
    "اسم الملف",
    "الحجم (بايت)",
    "المصدر",
    "وقت الرفع",
    "الرابط",
]


def _append_literal_row(sheet, values) -> None:
    sheet.append(values)
    for cell in sheet[sheet.max_row]:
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
    _append_literal_row(customer_sheet, CUSTOMER_HEADERS + extra_keys)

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
        )

    document_sheet = workbook.create_sheet("المستندات")
    document_sheet.sheet_view.rightToLeft = True
    _append_literal_row(document_sheet, DOCUMENT_HEADERS)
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
            )
            link_cell = document_sheet.cell(row=document_sheet.max_row, column=7)
            link_cell.hyperlink = link
            link_cell.style = "Hyperlink"

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
