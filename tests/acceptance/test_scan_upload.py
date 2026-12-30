from __future__ import annotations

import uuid

import pytest

from .helpers import ApiSession, login_admin, require_stack

pytestmark = pytest.mark.acceptance

PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"


def test_scan_upload_is_recorded_as_camera_scan():
    require_stack()
    admin = login_admin()
    status, customer = admin.post(
        "/api/customers",
        {"raw_house_number": str(700000 + uuid.uuid4().int % 100000), "full_name": "Acceptance Scan", "block": "1"},
    )
    assert status == 201, customer

    try:
        status, body = admin.post_multipart(
            f"/api/customers/{customer['id']}/attachments",
            {"source_type": "camera_scan", "label": "Scanned contract"},
            [("files", "scan.pdf", PDF, "application/pdf")],
        )
        assert status == 200, body
        assert body["stored_count"] == 1, body
        attachment = body["results"][0]["attachment"]
        assert attachment["source_type"] == "camera_scan"
        assert attachment["label"] == "Scanned contract"

        status, content, _headers = admin.get_raw(
            f"/api/attachments/{attachment['id']}/download"
        )
        assert status == 200
        assert content.startswith(b"%PDF")
    finally:
        admin.delete(f"/api/customers/{customer['id']}")
