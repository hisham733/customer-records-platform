from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from ..services.house_number import InvalidHouseNumber, validate_house_number


@dataclass
class SourceRow:
    row_number: int
    raw_house_number: str
    canonical_house_number: str | None
    full_name: str
    notes: str
    block: str = ""
    extra_fields: dict[str, str] = field(default_factory=dict)


@dataclass
class SystemCustomer:
    id: str
    canonical_house_number: str
    raw_house_number: str
    full_name: str
    notes: str
    extra_fields: dict[str, Any] = field(default_factory=dict)
    document_count: int = 0
    block: str = ""


@dataclass
class ComparisonRow:
    source_row: int | None
    raw_house_number: str
    canonical_house_number: str
    status: str
    difference: str
    source_value: str
    system_value: str
    system_documents: int
    resolved: bool = False
    block: str = ""


@dataclass
class Summary:
    source_rows: int
    system_customers: int
    matched: int
    missing_in_system: int
    extra_in_system: int
    field_mismatches: int
    duplicate_source: int
    conflicts_requiring_decision: int
    unexplained: int


def canonical_of(row: SourceRow) -> str | None:
    if row.canonical_house_number:
        try:
            return validate_house_number(row.canonical_house_number)
        except InvalidHouseNumber:
            return None
    try:
        return validate_house_number(row.raw_house_number)
    except InvalidHouseNumber:
        return None


def _text(value) -> str:
    return "" if value is None else str(value).strip()


def _normalized_house(value) -> str:
    text = _text(value)
    if not text:
        return ""
    try:
        return validate_house_number(text)
    except InvalidHouseNumber:
        return text


def _compare_fields(source: SourceRow, system: SystemCustomer) -> list[str]:
    differences: list[str] = []
    expected_raw = _text(source.raw_house_number) or _text(source.canonical_house_number)
    system_house = _text(system.raw_house_number) or _text(system.canonical_house_number)
    if _normalized_house(system_house) != _normalized_house(expected_raw):
        differences.append("raw_house_number")
    if _text(system.full_name) != _text(source.full_name):
        differences.append("full_name")
    if _text(system.notes) != _text(source.notes):
        differences.append("notes")
    if _text(system.block) != _text(source.block):
        differences.append("block")
    source_extras = {key: _text(value) for key, value in source.extra_fields.items()}
    system_extras = {key: _text(value) for key, value in (system.extra_fields or {}).items()}
    for key in sorted(set(source_extras) | set(system_extras)):
        if source_extras.get(key, "") != system_extras.get(key, ""):
            differences.append(f"extra_fields.{key}")
    return differences


def compare(
    source_rows: list[SourceRow],
    system_customers: list[SystemCustomer],
    decisions: dict[str, str] | None = None,
) -> tuple[list[ComparisonRow], Summary]:
    decisions = decisions or {}
    rows: list[ComparisonRow] = []

    by_canonical: dict[str, list[SourceRow]] = {}
    for source in source_rows:
        canonical = canonical_of(source)
        if canonical is None:
            rows.append(
                ComparisonRow(
                    source.row_number,
                    source.raw_house_number,
                    "",
                    "conflict_decision_required",
                    "house number is missing or invalid",
                    source.raw_house_number,
                    "",
                    0,
                    resolved=False,
                )
            )
            continue
        by_canonical.setdefault(canonical, []).append(source)

    system_by_canonical = {
        customer.canonical_house_number: customer for customer in system_customers
    }

    for canonical, sources in by_canonical.items():
        system = system_by_canonical.get(canonical)
        if len(sources) > 1:
            decision = decisions.get(canonical)
            for source in sources:
                rows.append(
                    ComparisonRow(
                        source.row_number,
                        source.raw_house_number,
                        canonical,
                        "duplicate_source",
                        f"{len(sources)} source rows share this house number",
                        source.full_name,
                        system.full_name if system else "",
                        system.document_count if system else 0,
                        resolved=bool(decision),
                    )
                )
            continue

        source = sources[0]
        if system is None:
            rows.append(
                ComparisonRow(
                    source.row_number,
                    source.raw_house_number,
                    canonical,
                    "missing_in_system",
                    "no customer with this canonical house number",
                    source.full_name,
                    "",
                    0,
                )
            )
            continue

        differences = _compare_fields(source, system)
        status = "field_mismatch" if differences else "matched"
        rows.append(
            ComparisonRow(
                source.row_number,
                source.raw_house_number,
                canonical,
                status,
                ", ".join(differences),
                source.full_name,
                system.full_name,
                system.document_count,
                resolved=bool(decisions.get(canonical)) if status != "matched" else True,
            )
        )

    source_canonicals = set(by_canonical)
    for canonical, system in system_by_canonical.items():
        if canonical in source_canonicals:
            continue
        rows.append(
            ComparisonRow(
                None,
                system.raw_house_number,
                canonical,
                "extra_in_system",
                "customer is not present in the source workbook",
                "",
                system.full_name,
                system.document_count,
                resolved=bool(decisions.get(canonical)),
            )
        )

    blocks_by_canonical: dict[str, str] = {}
    for sources in by_canonical.values():
        for source in sources:
            blocks_by_canonical.setdefault(canonical_of(source) or "", source.block)
    for customer in system_customers:
        blocks_by_canonical.setdefault(customer.canonical_house_number, customer.block)
    for row in rows:
        if row.canonical_house_number:
            row.block = blocks_by_canonical.get(row.canonical_house_number, "")

    unresolved_statuses = {
        "missing_in_system",
        "extra_in_system",
        "field_mismatch",
        "duplicate_source",
        "conflict_decision_required",
    }
    summary = Summary(
        source_rows=len(source_rows),
        system_customers=len(system_customers),
        matched=sum(1 for row in rows if row.status == "matched"),
        missing_in_system=sum(1 for row in rows if row.status == "missing_in_system"),
        extra_in_system=sum(1 for row in rows if row.status == "extra_in_system"),
        field_mismatches=sum(1 for row in rows if row.status == "field_mismatch"),
        duplicate_source=sum(1 for row in rows if row.status == "duplicate_source"),
        conflicts_requiring_decision=sum(
            1 for row in rows if row.status == "conflict_decision_required"
        ),
        unexplained=sum(
            1 for row in rows if row.status in unresolved_statuses and not row.resolved
        ),
    )
    return rows, summary
