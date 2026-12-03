from __future__ import annotations

from app.tools.reconcile_compare import (
    SourceRow,
    SystemCustomer,
    canonical_of,
    compare,
)


def source(row, raw, name="Ali", notes="", extras=None, canonical=""):
    return SourceRow(
        row_number=row,
        raw_house_number=raw,
        canonical_house_number=canonical,
        full_name=name,
        notes=notes,
        extra_fields=extras or {},
    )


def system(canonical, raw, name="Ali", notes="", extras=None, documents=0):
    return SystemCustomer(
        id=f"id-{canonical}",
        canonical_house_number=canonical,
        raw_house_number=raw,
        full_name=name,
        notes=notes,
        extra_fields=extras or {},
        document_count=documents,
    )


def test_canonical_prefers_the_canonical_column():
    assert canonical_of(source(2, "43 -- 6", canonical="43-6")) == "43-6"
    assert canonical_of(source(2, "43 -- 6")) == "43-6"
    assert canonical_of(source(2, "043-06")) == "43-6"
    assert canonical_of(source(2, "---")) is None


def test_zero_padded_raw_house_number_is_not_a_mismatch():
    rows, summary = compare([source(2, "043-06")], [system("43-6", "43-6")])
    assert rows[0].status == "matched"
    assert summary.unexplained == 0


def test_matched_row():
    rows, summary = compare([source(2, "41")], [system("41", "41", documents=2)])
    assert rows[0].status == "matched"
    assert rows[0].system_documents == 2
    assert summary.unexplained == 0


def test_missing_and_extra_rows():
    rows, summary = compare(
        [source(2, "41"), source(3, "42")],
        [system("41", "41"), system("43", "43", name="Extra")],
    )
    statuses = {row.status for row in rows}
    assert statuses == {"matched", "missing_in_system", "extra_in_system"}
    assert summary.unexplained == 2


def test_field_mismatch_including_additional_fields():
    rows, summary = compare(
        [source(2, "41", name="Ali", notes="note", extras={"Unit": "A"})],
        [system("41", "41", name="Ahmad", notes="", extras={"Unit": "B"})],
    )
    assert rows[0].status == "field_mismatch"
    assert "full_name" in rows[0].difference
    assert "notes" in rows[0].difference
    assert "extra_fields.Unit" in rows[0].difference
    assert summary.unexplained == 1


def test_duplicate_source_requires_a_decision():
    rows, summary = compare(
        [
            source(2, "41", name="One"),
            source(3, "41 - 0", name="Three"),
            source(4, "41", name="Two"),
        ],
        [system("41", "41"), system("41-0", "41 - 0", name="Three")],
    )
    duplicate_rows = [row for row in rows if row.status == "duplicate_source"]
    assert len(duplicate_rows) == 2
    assert summary.unexplained == 2


def test_a_decision_resolves_a_duplicate():
    rows, summary = compare(
        [source(2, "41", name="One"), source(3, "41", name="Two")],
        [system("41", "41")],
        decisions={"41": "merge"},
    )
    assert all(row.status == "duplicate_source" and row.resolved for row in rows)
    assert summary.unexplained == 0


def test_invalid_source_house_number_is_a_conflict():
    rows, summary = compare([source(2, "---", name="Bad")], [])
    assert rows[0].status == "conflict_decision_required"
    assert summary.unexplained == 1
