from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter


class RegisterColumnError(ValueError):
    pass


@dataclass(frozen=True)
class RegisterColumn:
    key: str
    header: str
    width: float
    number_format: str
    horizontal: str
    font_name: str
    font_color: str | None


REGISTER_COLUMNS: tuple[RegisterColumn, ...] = (
    RegisterColumn("seq", "الرقم", 16.91, "General", "center", "Arabic Transparent", "FF0000"),
    RegisterColumn(
        "name", "الاســـــــــــــــــــــــم", 59.27, "General", "right", "Arial", None
    ),
    RegisterColumn("block", "بلوك", 11.09, "General", "center", "Arabic Transparent", "7030A0"),
    RegisterColumn("house", "رقم المنزل", 16.45, "@", "center", "Arabic Transparent", "C00000"),
    RegisterColumn("phone", "الهاتف", 78.91, "@", "center", "Arabic Transparent", "C00000"),
    RegisterColumn("location", "الموقع", 78.91, "@", "center", "Arabic Transparent", "C00000"),
    RegisterColumn("notes", "الملاحظات", 78.91, "General", "right", "Arabic Transparent", "4472C4"),
)

_BY_KEY = {column.key: column for column in REGISTER_COLUMNS}
_KEYS = tuple(column.key for column in REGISTER_COLUMNS)

_HEADER_FONT = Font(name="Arial", size=20, bold=True, color="FFFFFF")
_HEADER_FILL = PatternFill(fill_type="solid", fgColor="333F50")
_HEADER_ALIGNMENT = Alignment(horizontal="center", vertical="center", wrap_text=True)
_HEADER_BORDER = Border(
    left=Side(style="thick"),
    right=Side(style="thick"),
    bottom=Side(style="thick"),
)
_DATA_FILL = PatternFill(fill_type="solid", fgColor="FFFFFF")
_DATA_ALIGNMENTS = {
    column.key: Alignment(horizontal=column.horizontal, vertical="bottom", wrap_text=True)
    for column in REGISTER_COLUMNS
}
_DATA_FONTS = {
    column.key: Font(
        name=column.font_name,
        size=20,
        bold=True,
        color=column.font_color,
    )
    if column.font_color
    else Font(name=column.font_name, size=20, bold=True)
    for column in REGISTER_COLUMNS
}
_DATA_BORDER_FIRST = Border(
    left=Side(style="thin"),
    right=Side(style="thin"),
    bottom=Side(style="thin"),
)
_DATA_BORDER = Border(
    left=Side(style="thin"),
    right=Side(style="thin"),
    top=Side(style="thin"),
    bottom=Side(style="thin"),
)
_ROW_HEIGHT = 35.25


def normalize_columns(columns: str | Iterable[str] | None) -> list[str]:
    if columns is None:
        return list(_KEYS)

    values = columns.split(",") if isinstance(columns, str) else list(columns)
    requested = {str(value).strip() for value in values if str(value).strip()}
    unknown = sorted(requested - set(_KEYS))
    if unknown:
        raise RegisterColumnError(f"أعمدة غير معروفة: {', '.join(unknown)}")
    if not requested:
        raise RegisterColumnError("اختر عموداً واحداً على الأقل.")
    return [key for key in _KEYS if key in requested]


def _values_for(customer, sequence: int) -> dict:
    return {
        "seq": sequence,
        "name": customer.full_name or "",
        "block": customer.block or "",
        "house": customer.canonical_house_number or "",
        "phone": customer.phone or "",
        "location": customer.location or "",
        "notes": customer.notes or "",
    }


def build_register_workbook(customers, columns: str | Iterable[str] | None = None) -> bytes:
    selected = normalize_columns(columns)
    specs = [_BY_KEY[key] for key in selected]

    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "البلوكات "
    sheet.sheet_view.rightToLeft = True
    sheet.sheet_view.showGridLines = True
    sheet.sheet_view.zoomScale = 55
    sheet.sheet_properties.tabColor = "800080"
    sheet.print_title_rows = "1:1"
    sheet.page_setup.orientation = "portrait"
    sheet.page_setup.fitToWidth = 1
    sheet.page_setup.fitToHeight = 1
    sheet.page_setup.paperSize = 9
    sheet.page_margins.left = 0.25
    sheet.page_margins.right = 0.25
    sheet.page_margins.top = 0.75
    sheet.page_margins.bottom = 0.75

    for index, spec in enumerate(specs, start=1):
        cell = sheet.cell(row=1, column=index, value=spec.header)
        cell.font = _HEADER_FONT
        cell.fill = _HEADER_FILL
        cell.border = _HEADER_BORDER
        cell.alignment = _HEADER_ALIGNMENT
        cell.number_format = spec.number_format
        sheet.column_dimensions[get_column_letter(index)].width = spec.width
    sheet.row_dimensions[1].height = _ROW_HEIGHT

    for row_index, customer in enumerate(customers, start=2):
        values = _values_for(customer, row_index - 1)
        border = _DATA_BORDER_FIRST if row_index == 2 else _DATA_BORDER
        for column_index, spec in enumerate(specs, start=1):
            cell = sheet.cell(row=row_index, column=column_index, value=values[spec.key])
            if cell.data_type == "f" and isinstance(cell.value, str):
                cell.data_type = "s"
            cell.font = _DATA_FONTS[spec.key]
            cell.fill = _DATA_FILL
            cell.border = border
            cell.alignment = _DATA_ALIGNMENTS[spec.key]
            cell.number_format = spec.number_format
        sheet.row_dimensions[row_index].height = _ROW_HEIGHT

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
