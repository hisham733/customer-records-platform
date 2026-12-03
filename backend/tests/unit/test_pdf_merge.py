from __future__ import annotations

import pytest

from app.services.pdf_merge import MergeFailure, MergePart, merge_pdf_parts
from tests.helpers.merge_data import encrypted_pdf_bytes, image_bytes, pdf_bytes


def test_merges_pdfs_and_images_in_order_and_counts_pages():
    parts = [
        MergePart(pdf_bytes(pages=2), "application/pdf"),
        MergePart(image_bytes("PNG"), "image/png"),
        MergePart(pdf_bytes(pages=1), "application/pdf"),
    ]
    result = merge_pdf_parts(parts, 10_000_000)
    assert result.pages == 4
    assert result.data.startswith(b"%PDF")


def test_rejects_encrypted_and_invalid_pdf():
    with pytest.raises(MergeFailure) as encrypted:
        merge_pdf_parts([MergePart(encrypted_pdf_bytes(), "application/pdf")], 10_000_000)
    assert encrypted.value.code == "encrypted_pdf"

    with pytest.raises(MergeFailure) as invalid:
        merge_pdf_parts([MergePart(b"not a pdf", "application/pdf")], 10_000_000)
    assert invalid.value.code == "invalid_pdf"


def test_rejects_unsupported_and_too_large_output():
    with pytest.raises(MergeFailure) as unsupported:
        merge_pdf_parts([MergePart(b"x", "text/plain")], 10_000_000)
    assert unsupported.value.code == "unsupported_type"

    with pytest.raises(MergeFailure) as large:
        merge_pdf_parts([MergePart(pdf_bytes(), "application/pdf")], 10)
    assert large.value.code == "output_too_large"
