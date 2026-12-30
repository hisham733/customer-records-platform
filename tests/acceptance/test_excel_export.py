from __future__ import annotations

import uuid
from io import BytesIO

import pytest
from openpyxl import load_workbook

from .helpers import base_url, login_admin, require_stack, ssl_context

pytestmark = pytest.mark.acceptance

PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"


def test_export_contains_links_that_open_without_a_session():
    require_stack()
    admin = login_admin()
    house = str(800000 + uuid.uuid4().int % 100000)
    customer = admin.post(
        "/api/customers", {"raw_house_number": house, "full_name": "Export Tester", "block": "1"}
    )[1]
    try:
        status, body = admin.post_multipart(
            f"/api/customers/{customer['id']}/attachments",
            {"source_type": "upload"},
            [("files", "export.pdf", PDF, "application/pdf")],
        )
        assert status == 200 and body["stored_count"] == 1, body
        token = body["results"][0]["attachment"]["public_token"]

        status, content, headers = admin.get_raw("/api/excel/export")
        assert status == 200
        assert "spreadsheetml" in headers.get("Content-Type", headers.get("content-type", ""))

        workbook = load_workbook(BytesIO(content), read_only=True)
        assert workbook.sheetnames == ["العملاء", "المستندات"]
        links = [row[7] for row in workbook["المستندات"].iter_rows(min_row=2, values_only=True)]
        link = next((value for value in links if token in str(value)), None)
        assert link is not None

        import urllib.request

        with urllib.request.urlopen(link, timeout=30, context=ssl_context()) as response:
            assert response.status == 200
            assert response.read() == PDF
    finally:
        admin.delete(f"/api/customers/{customer['id']}")
