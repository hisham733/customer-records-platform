from __future__ import annotations

from collections import defaultdict
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

from ..messages_ar import issue_label, issue_message

REPORT_HEADERS = ["الصف", "البلوك", "رقم المنزل", "النوع", "القيمة", "الرسالة"]
SUMMARY_HEADERS = ["الرمز", "السبب", "العدد", "الصفوف"]

_HEADER_FILL = PatternFill("solid", fgColor="DDEBF7")
_HEADER_FONT = Font(bold=True)


def _style_header(sheet, columns: int) -> None:
    for cell in sheet[1][:columns]:
        cell.font = _HEADER_FONT
        cell.fill = _HEADER_FILL
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    sheet.row_dimensions[1].height = 24
    sheet.freeze_panes = "A2"
    sheet.print_title_rows = "1:1"
    sheet.page_setup.orientation = "landscape"
    sheet.page_setup.fitToWidth = 1
    sheet.page_setup.fitToHeight = 0
    sheet.sheet_properties.pageSetUpPr.fitToPage = True


def _set_widths(sheet, widths: dict[str, int]) -> None:
    for column, width in widths.items():
        sheet.column_dimensions[column].width = width


def _groups(issues):
    grouped: dict[tuple[str, str], set[int]] = defaultdict(set)
    for issue in issues:
        code = issue.issue_code or issue.issue_type
        grouped[(code, issue.issue_type)].add(issue.row_number)
    return sorted(
        grouped.items(), key=lambda item: (-len(item[1]), item[0][0])
    )


def build_issues_report(issues) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "المشكلات"
    sheet.sheet_view.rightToLeft = True
    sheet.append(REPORT_HEADERS)
    _style_header(sheet, len(REPORT_HEADERS))
    _set_widths(sheet, {"A": 9, "B": 10, "C": 17, "D": 34, "E": 17, "F": 58})
    for issue in issues:
        sheet.append(
            [
                issue.row_number,
                issue.block or "",
                issue.house_number or "",
                issue_label(issue.issue_code or issue.issue_type),
                issue.value or "",
                issue_message(issue.issue_code or issue.issue_type, issue.message),
            ]
        )
        for cell in sheet[sheet.max_row]:
            extra = {"readingOrder": 1} if cell.column in (2, 3, 5) else {}
            cell.alignment = Alignment(
                horizontal="right" if cell.column == 6 else "center",
                vertical="top",
                wrap_text=cell.column == 6,
                **extra,
            )
    sheet.auto_filter.ref = sheet.dimensions

    summary = workbook.create_sheet("ملخص المشكلات")
    summary.sheet_view.rightToLeft = True
    summary.append(SUMMARY_HEADERS)
    _style_header(summary, len(SUMMARY_HEADERS))
    _set_widths(summary, {"A": 34, "B": 46, "C": 10, "D": 70})
    for (code, _issue_type), rows in _groups(issues):
        summary.append(
            [
                code,
                issue_label(code),
                len(rows),
                ", ".join(str(row) for row in sorted(rows)),
            ]
        )
        for cell in summary[summary.max_row]:
            cell.alignment = Alignment(
                horizontal="right" if cell.column == 2 else "center",
                vertical="top",
                wrap_text=cell.column == 4,
            )
    summary.auto_filter.ref = summary.dimensions

    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
