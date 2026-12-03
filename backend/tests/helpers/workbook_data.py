from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook


def write_workbook(path: Path, rows: list[list], headers: list[str]) -> Path:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(headers)
    for row in rows:
        sheet.append(row)
    path.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(path)
    return path
