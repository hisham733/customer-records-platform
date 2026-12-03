from __future__ import annotations

import pytest

from app.excel.headers import (
    WorkbookHeaderError,
    descriptive_label,
    is_legacy_header,
    map_headers,
    normalize_header,
    value_at,
)


def test_normalises_spacing_and_case():
    assert normalize_header("  Raw_House   Number ") == "raw house number"


def test_maps_aliases_and_extras():
    mapping = map_headers(["House Number", "Name", "Remarks", "Unit", "Phone", "Location"])
    assert mapping.raw_index == 0
    assert mapping.name_index == 1
    assert mapping.notes_index == 2
    assert mapping.phone_index == 4
    assert mapping.location_index == 5
    assert mapping.extras == [(3, "Unit")]
    assert mapping.legacy == []


def test_maps_legacy_columns():
    mapping = map_headers(["Raw House Number", "Attachment Rent Receipt", "Attachment 1"])
    assert mapping.legacy == [(1, "Attachment Rent Receipt"), (2, "Attachment 1")]


def test_missing_house_number_is_an_error():
    with pytest.raises(WorkbookHeaderError):
        map_headers(["Name", "Notes"])


def test_duplicate_field_header_is_an_error():
    with pytest.raises(WorkbookHeaderError):
        map_headers(["House Number", "raw_house_number", "Name"])


def test_legacy_detection_is_prefix_based():
    assert is_legacy_header("Attachment 1")
    assert is_legacy_header("document-2")
    assert is_legacy_header("Documents Notes")
    assert not is_legacy_header("Rent Receipt")


def test_value_at_handles_missing_columns():
    assert value_at(("a", "b"), 1) == "b"
    assert value_at(("a",), 5) == ""
    assert value_at(None, 0) == ""


@pytest.mark.parametrize(
    ("header", "filename", "expected"),
    [
        ("Attachment Rent Receipt", "receipt.pdf", "Attachment Rent Receipt"),
        ("Attachment 1", "receipt.pdf", "receipt"),
        ("Attachment", "contract.docx", "contract"),
        ("Document-2", "photo.jpg", "photo"),
        ("", "scan.pdf", "scan"),
    ],
)
def test_descriptive_label(header, filename, expected):
    assert descriptive_label(header, filename) == expected


def test_maps_arabic_headers_and_block():
    mapping = map_headers(["السكن", "الاسم", "البلوك", "ملاحظات"])
    assert mapping.raw_index == 0
    assert mapping.name_index == 1
    assert mapping.block_index == 2
    assert mapping.notes_index == 3
    assert mapping.has_house_number


def test_maps_arabic_housing_aliases():
    for header in ("السكن", "رقم السكن", "رقم المنزل"):
        mapping = map_headers([header, "الاسم"])
        assert mapping.raw_index == 0
