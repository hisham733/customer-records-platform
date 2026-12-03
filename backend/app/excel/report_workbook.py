from __future__ import annotations

from io import BytesIO

from openpyxl import Workbook

from ..messages_ar import issue_label, issue_message

REPORT_HEADERS = ["الصف", "السكن", "النوع", "القيمة", "الرسالة"]


def build_issues_report(issues) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "المشكلات"
    sheet.sheet_view.rightToLeft = True
    sheet.append(REPORT_HEADERS)
    for issue in issues:
        sheet.append(
            [
                issue.row_number,
                issue.house_number or "",
                issue_label(issue.issue_type),
                issue.value or "",
                issue_message(issue.issue_type, issue.message),
            ]
        )
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
