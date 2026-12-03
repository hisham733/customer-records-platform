from __future__ import annotations

import pytest

from app.services.file_types import (
    RejectedFile,
    allowed_extensions,
    clean_original_filename,
    extension_for,
    validate_upload,
)
from tests.helpers.attachment_data import (
    DOC_BYTES,
    DOCX_BYTES,
    JPEG_BYTES,
    PDF_BYTES,
    PNG_BYTES,
    TIFF_BYTES,
    WEBP_BYTES,
)


@pytest.mark.parametrize(
    ("filename", "content", "mime"),
    [
        ("a.pdf", PDF_BYTES, "application/pdf"),
        ("a.jpg", JPEG_BYTES, "image/jpeg"),
        ("a.jpeg", JPEG_BYTES, "image/jpeg"),
        ("a.png", PNG_BYTES, "image/png"),
        ("a.webp", WEBP_BYTES, "image/webp"),
        ("a.tif", TIFF_BYTES, "image/tiff"),
        ("a.tiff", TIFF_BYTES, "image/tiff"),
        ("a.doc", DOC_BYTES, "application/msword"),
        (
            "a.docx",
            DOCX_BYTES,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ),
        ("a.xls", DOC_BYTES, "application/vnd.ms-excel"),
        (
            "a.xlsx",
            DOCX_BYTES,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ),
    ],
)
def test_allowed_types_are_accepted(filename, content, mime):
    assert validate_upload(filename, content[:32]).mime_type == mime


def test_extension_is_case_insensitive():
    assert validate_upload("A.PDF", PDF_BYTES).mime_type == "application/pdf"


def test_unknown_extension_is_rejected():
    with pytest.raises(RejectedFile) as excinfo:
        extension_for("a.exe")
    assert excinfo.value.code == "file_type_not_allowed"


def test_renamed_file_is_rejected_by_signature():
    with pytest.raises(RejectedFile) as excinfo:
        validate_upload("a.pdf", b"MZ\x90\x00" + b"0" * 30)
    assert excinfo.value.code == "file_type_not_allowed"


def test_pdf_extension_with_jpeg_content_is_rejected():
    with pytest.raises(RejectedFile):
        validate_upload("a.pdf", JPEG_BYTES)


def test_empty_file_is_rejected():
    with pytest.raises(RejectedFile) as excinfo:
        validate_upload("a.pdf", b"")
    assert excinfo.value.code == "empty_file"


def test_allowed_extensions_are_listed():
    assert ".pdf" in allowed_extensions()
    assert ".doc" in allowed_extensions()
    assert ".exe" not in allowed_extensions()


def test_original_name_strips_directories_and_is_bounded():
    assert clean_original_filename("../../etc/passwd", ".pdf") == "passwd"
    assert clean_original_filename("", ".pdf") == "document.pdf"
    assert len(clean_original_filename("x" * 500, ".pdf")) == 255
