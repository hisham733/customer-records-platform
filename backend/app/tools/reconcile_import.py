from __future__ import annotations

import argparse
import csv
import sys
from io import BytesIO
from pathlib import Path

import httpx
from openpyxl import Workbook, load_workbook

from ..excel.headers import HeaderMap, WorkbookHeaderError, map_headers, value_at
from ..messages_ar import status_label
from .reconcile_compare import (
    ComparisonRow,
    SourceRow,
    Summary,
    SystemCustomer,
    compare,
)


def read_source(path: Path) -> list[SourceRow]:
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        sheet = next(
            (workbook[name] for name in ("العملاء", "Customers") if name in workbook.sheetnames),
            workbook.active,
        )
        rows = sheet.iter_rows(values_only=True)
        headers = next(rows, None)
        if headers is None:
            raise ValueError("The source workbook is empty")
        header_map: HeaderMap = map_headers(list(headers))
        source_rows: list[SourceRow] = []
        for row_number, values in enumerate(rows, start=2):
            if values is None or all(value is None or str(value).strip() == "" for value in values):
                continue
            source_rows.append(
                SourceRow(
                    row_number=row_number,
                    raw_house_number=value_at(values, header_map.raw_index),
                    canonical_house_number=value_at(values, header_map.canonical_index),
                    full_name=value_at(values, header_map.name_index),
                    notes=value_at(values, header_map.notes_index),
                    block=value_at(values, header_map.block_index),
                    extra_fields={
                        header: value_at(values, index)
                        for index, header in header_map.extras
                        if value_at(values, index)
                    },
                )
            )
        return source_rows
    finally:
        workbook.close()


def _document_counts(content: bytes) -> dict[str, int]:
    workbook = load_workbook(BytesIO(content), read_only=True)
    try:
        if "المستندات" not in workbook.sheetnames and "Documents" not in workbook.sheetnames:
            return {}
        document_sheet = (
            workbook["المستندات"]
            if "المستندات" in workbook.sheetnames
            else workbook["Documents"]
        )
        counts: dict[str, int] = {}
        for row in document_sheet.iter_rows(min_row=2, values_only=True):
            canonical = str(row[0] or "").strip()
            if canonical:
                counts[canonical] = counts.get(canonical, 0) + 1
        return counts
    finally:
        workbook.close()


def fetch_system(client: httpx.Client) -> list[SystemCustomer]:
    customers: list[SystemCustomer] = []
    page = 1
    while True:
        response = client.get("/api/customers", params={"page": page, "page_size": 200})
        response.raise_for_status()
        body = response.json()
        for item in body["items"]:
            customers.append(
                SystemCustomer(
                    id=item["id"],
                    canonical_house_number=item["canonical_house_number"],
                    raw_house_number=item["raw_house_number"],
                    full_name=item["full_name"],
                    notes=item.get("notes") or "",
                    extra_fields=item.get("extra_fields") or {},
                    block=item.get("block") or "",
                )
            )
        if page >= body.get("pages", 0):
            break
        page += 1

    counts: dict[str, int] = {}
    try:
        export = client.get("/api/excel/export")
        if export.status_code == 200:
            counts = _document_counts(export.content)
    except httpx.HTTPError:
        counts = {}

    for customer in customers:
        customer.document_count = counts.get(customer.canonical_house_number, 0)
    return customers


def read_decisions(path: Path | None) -> dict[str, str]:
    if path is None:
        return {}
    decisions: dict[str, str] = {}
    with path.open(newline="", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            canonical = (row.get("canonical") or row.get("Canonical") or "").strip()
            decision = (row.get("decision") or row.get("Decision") or "").strip().lower()
            applied = (row.get("applied") or row.get("Applied") or "yes").strip().lower()
            if canonical and decision and applied in ("yes", "true", "1"):
                decisions[canonical] = decision
    return decisions


def write_report(
    output: Path,
    *,
    source_path: Path,
    base_url: str,
    rows: list[ComparisonRow],
    summary: Summary,
    decisions: dict[str, str],
) -> None:
    workbook = Workbook()

    sheet = workbook.active
    sheet.title = "الملخص"
    sheet.sheet_view.rightToLeft = True
    sheet.append(["الحقل", "القيمة"])
    for field, value in [
        ("صفوف المصدر", summary.source_rows),
        ("عملاء النظام", summary.system_customers),
        ("مطابق", summary.matched),
        ("مفقود في النظام", summary.missing_in_system),
        ("زائد في النظام", summary.extra_in_system),
        ("اختلاف في الحقول", summary.field_mismatches),
        ("مكرر في المصدر", summary.duplicate_source),
        ("يحتاج قراراً", summary.conflicts_requiring_decision),
        ("فروق غير مفسرة", summary.unexplained),
        ("ملف المصدر", str(source_path)),
        ("عنوان النظام", base_url),
    ]:
        sheet.append([field, value])

    customers = workbook.create_sheet("العملاء")
    customers.sheet_view.rightToLeft = True
    customers.append(
        [
            "صف المصدر",
            "القيمة المدخلة",
            "رقم المنزل",
            "البلوك",
            "الحالة",
            "الاختلاف",
            "قيمة المصدر",
            "قيمة النظام",
            "مستندات النظام",
            "تم الحل",
        ]
    )
    for row in rows:
        customers.append(
            [
                row.source_row or "",
                row.raw_house_number,
                row.canonical_house_number,
                row.block,
                status_label(row.status),
                row.difference,
                row.source_value,
                row.system_value,
                row.system_documents,
                "نعم" if row.resolved else "لا",
            ]
        )

    decision_sheet = workbook.create_sheet("القرارات")
    decision_sheet.sheet_view.rightToLeft = True
    decision_sheet.append(
        [
            "رقم المنزل",
            "صف المصدر",
            "الاختلاف",
            "قرار المكتب",
            "تم التطبيق",
            "القرار بواسطة",
            "تاريخ القرار",
        ]
    )
    for row in rows:
        if row.status == "matched":
            continue
        decision_sheet.append(
            [
                row.canonical_house_number,
                row.source_row or "",
                row.difference,
                decisions.get(row.canonical_house_number, ""),
                "نعم" if decisions.get(row.canonical_house_number) else "",
                "",
                "",
            ]
        )

    output.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(output)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Reconcile a source workbook with the running system"
    )
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--username", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--decisions", type=Path)
    parser.add_argument("--insecure", action="store_true")
    args = parser.parse_args(argv)

    if not args.source.exists():
        print(f"Source workbook not found: {args.source}", file=sys.stderr)
        return 2
    try:
        source_rows = read_source(args.source)
    except (WorkbookHeaderError, ValueError, OSError) as exc:
        print(f"Source workbook rejected: {exc}", file=sys.stderr)
        return 2

    try:
        with httpx.Client(
            base_url=args.base_url.rstrip("/"),
            verify=not args.insecure,
            follow_redirects=True,
            timeout=60,
        ) as client:
            response = client.post(
                "/api/auth/login",
                json={"username": args.username, "password": args.password},
            )
            if response.status_code != 200:
                print("Sign-in failed; check the administrator credentials.", file=sys.stderr)
                return 1
            system_customers = fetch_system(client)
    except httpx.HTTPError as exc:
        print(f"Could not reach the system: {exc}", file=sys.stderr)
        return 1

    decisions = read_decisions(args.decisions)
    rows, summary = compare(source_rows, system_customers, decisions)
    write_report(
        args.output,
        source_path=args.source,
        base_url=args.base_url,
        rows=rows,
        summary=summary,
        decisions=decisions,
    )
    print(
        f"Reconciliation written to {args.output}: "
        f"{summary.source_rows} source rows, {summary.unexplained} unexplained differences."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
