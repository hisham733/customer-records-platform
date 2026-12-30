from __future__ import annotations

import urllib.error
import urllib.request
import uuid

import pytest

from .helpers import (
    ApiSession,
    base_url,
    compose,
    login_admin,
    require_stack,
    ssl_context,
    wait_healthy,
)

pytestmark = pytest.mark.acceptance

PDF = b"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n"


def create_customer(session: ApiSession) -> dict:
    status, body = session.post(
        "/api/customers",
        {"raw_house_number": str(900000 + uuid.uuid4().int % 100000), "full_name": "Acceptance Link", "block": "1"},
    )
    assert status == 201, body
    return body


def upload_pdf(session: ApiSession, customer_id: str, source: str = "upload") -> dict:
    status, body = session.post_multipart(
        f"/api/customers/{customer_id}/attachments",
        {"source_type": source, "label": "Acceptance document"},
        [("files", "acceptance.pdf", PDF, "application/pdf")],
    )
    assert status == 200, body
    assert body["stored_count"] == 1, body
    return body["results"][0]["attachment"]


def open_public(url: str):
    request = urllib.request.Request(f"{base_url()}{url}", method="GET")
    try:
        with urllib.request.urlopen(request, timeout=30, context=ssl_context()) as response:
            return response.status, response.read(), dict(response.headers)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), dict(exc.headers)


def test_attachment_upload_and_delete_round_trip():
    require_stack()
    admin = login_admin()
    customer = create_customer(admin)
    try:
        attachment = upload_pdf(admin, customer["id"])
        status, body = admin.get(f"/api/customers/{customer['id']}/attachments")
        assert status == 200, body
        assert body["items"][0]["id"] == attachment["id"]
        assert body["items"][0]["uploaded_by_name"]

        status, content, headers = admin.get_raw(f"/api/attachments/{attachment['id']}/download")
        assert status == 200
        assert content == PDF
        assert "inline" in headers.get("Content-Disposition", headers.get("content-disposition", ""))

        assert admin.delete(f"/api/attachments/{attachment['id']}")[0] == 204
    finally:
        admin.delete(f"/api/customers/{customer['id']}")


def test_public_link_survives_restart_and_dies_with_deletion():
    require_stack()
    admin = login_admin()
    customer = create_customer(admin)
    try:
        attachment = upload_pdf(admin, customer["id"])
        url = attachment["public_url"]

        status, content, headers = open_public(url)
        assert status == 200
        assert content == PDF
        assert headers.get("X-Content-Type-Options", headers.get("x-content-type-options")) == "nosniff"

        compose("restart")
        healthy, _ = wait_healthy(180)
        assert healthy, "stack unhealthy after restart"

        status, content, _headers = open_public(url)
        assert status == 200
        assert content == PDF

        assert admin.delete(f"/api/attachments/{attachment['id']}")[0] == 204
        status, _content, _headers = open_public(url)
        assert status == 404
    finally:
        admin.delete(f"/api/customers/{customer['id']}")


def test_unknown_public_token_is_not_found():
    require_stack()
    status, _content, _headers = open_public("/f/" + "x" * 43)
    assert status == 404
