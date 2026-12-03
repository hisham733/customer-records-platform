from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from .headers import HeaderMap, WorkbookHeaderError, map_headers


class WorkbookImportError(RuntimeError):
    def __init__(self, code: str, detail: str) -> None:
        self.code = code
        self.detail = detail
        super().__init__(detail)


@dataclass(frozen=True)
class WorkbookInspection:
    header_map: HeaderMap
    data_rows: int


def _customer_sheet(workbook):
    for name in ("العملاء", "Customers"):
        if name in workbook.sheetnames:
            return workbook[name]
    return workbook.active


def _is_empty_row(values) -> bool:
    if values is None:
        return True
    return all(value is None or str(value).strip() == "" for value in values)


def _open(path: Path):
    try:
        return load_workbook(path, read_only=True, data_only=True, keep_vba=False)
    except (InvalidFileException, OSError, ValueError) as exc:
        raise WorkbookImportError("not_xlsx", "The workbook could not be read.") from exc


def inspect_workbook(path: Path, max_rows: int) -> WorkbookInspection:
    workbook = _open(path)
    try:
        sheet = _customer_sheet(workbook)
        rows = sheet.iter_rows(values_only=True)
        headers = next(rows, None)
        if headers is None:
            raise WorkbookImportError("missing_columns", "The workbook is empty.")
        try:
            header_map = map_headers(list(headers))
        except WorkbookHeaderError as exc:
            raise WorkbookImportError("missing_columns", str(exc)) from exc

        count = 0
        for values in rows:
            if _is_empty_row(values):
                continue
            count += 1
            if count > max_rows:
                raise WorkbookImportError(
                    "too_many_rows", f"The workbook has more than {max_rows} data rows."
                )
        return WorkbookInspection(header_map=header_map, data_rows=count)
    finally:
        workbook.close()


def iter_rows(path: Path):
    workbook = _open(path)
    try:
        sheet = _customer_sheet(workbook)
        rows = sheet.iter_rows(values_only=True)
        headers = next(rows, None)
        if headers is None:
            return
        try:
            header_map = map_headers(list(headers))
        except WorkbookHeaderError as exc:
            raise WorkbookImportError("missing_columns", str(exc)) from exc

        for row_number, values in enumerate(rows, start=2):
            if _is_empty_row(values):
                continue
            yield row_number, header_map, values
    finally:
        workbook.close()
