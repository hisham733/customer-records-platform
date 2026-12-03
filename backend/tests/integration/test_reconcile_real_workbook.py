from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook, load_workbook

from app.tools.reconcile_compare import SystemCustomer, compare
from app.tools.reconcile_import import read_decisions, read_source, write_report


def make_workbook(path: Path) -> Path:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Customers"
    sheet.append(["Raw House Number", "Full Name", "Notes", "Unit"])
    sheet.append(["41", "Ali", "note", "A"])
    sheet.append(["42", "Siti", "", ""])
    workbook.save(path)
    return path


def test_reads_the_source_workbook(tmp_path):
    source = read_source(make_workbook(tmp_path / "source.xlsx"))
    assert len(source) == 2
    assert source[0].extra_fields == {"Unit": "A"}
    assert source[1].notes == ""


def test_report_sheets_and_counts(tmp_path):
    source_rows = read_source(make_workbook(tmp_path / "source.xlsx"))
    system = [
        SystemCustomer(
            id="1",
            canonical_house_number="41",
            raw_house_number="41",
            full_name="Ali",
            notes="note",
            extra_fields={"Unit": "A"},
            document_count=2,
        )
    ]
    rows, summary = compare(source_rows, system)
    output = tmp_path / "report.xlsx"
    write_report(
        output,
        source_path=tmp_path / "source.xlsx",
        base_url="http://testserver",
        rows=rows,
        summary=summary,
        decisions={},
    )
    workbook = load_workbook(output, read_only=True)
    assert workbook.sheetnames == ["الملخص", "العملاء", "القرارات"]
    summary_values = {
        row[0]: row[1]
        for row in workbook["الملخص"].iter_rows(min_row=2, values_only=True)
    }
    assert summary_values["صفوف المصدر"] == 2
    assert summary_values["فروق غير مفسرة"] == 1
    customer_statuses = {
        row[4] for row in workbook["العملاء"].iter_rows(min_row=2, values_only=True)
    }
    assert customer_statuses == {"مطابق", "مفقود في النظام"}


def test_reads_decision_csv(tmp_path):
    path = tmp_path / "decisions.csv"
    path.write_text("canonical,decision,applied\n41,merge,yes\n42,keep,no\n", encoding="utf-8")
    assert read_decisions(path) == {"41": "merge"}
