from __future__ import annotations

from fastapi.testclient import TestClient

from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.attachment_data import DOCX_BYTES, PDF_BYTES, upload_files

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def create_with_document(client, filename="receipt.pdf", content=PDF_BYTES) -> tuple[dict, dict]:
    customer = client.post(
        "/api/customers",
        json={"raw_house_number": "70", "full_name": "Link Tester", "block": "1"},
    ).json()
    result = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files((filename, content, "application/octet-stream")),
        data={"source_type": "upload"},
    ).json()
    return customer, result["results"][0]["attachment"]


def test_public_pdf_link_opens_without_a_session(client, admin, attachment_root):
    admin_login(client)
    _customer, attachment = create_with_document(client)

    anonymous = TestClient(client.app)
    with anonymous:
        response = anonymous.get(f"/f/{attachment['public_token']}")
        assert response.status_code == 200
        assert response.content == PDF_BYTES
        assert response.headers["content-type"].startswith("application/pdf")
        assert "inline" in response.headers["content-disposition"]
        assert response.headers["x-content-type-options"] == "nosniff"
        assert "no-store" in response.headers["cache-control"]


def test_office_link_is_a_download(client, admin, attachment_root):
    admin_login(client)
    _customer, attachment = create_with_document(
        client, filename="contract.docx", content=DOCX_BYTES
    )
    anonymous = TestClient(client.app)
    with anonymous:
        response = anonymous.get(f"/f/{attachment['public_token']}")
        assert response.status_code == 200
        assert "attachment" in response.headers["content-disposition"]


def test_unknown_and_deleted_tokens_are_not_found(client, admin, attachment_root):
    admin_login(client)
    _customer, attachment = create_with_document(client)
    anonymous = TestClient(client.app)
    with anonymous:
        assert anonymous.get("/f/not-a-real-token").status_code == 404
        assert anonymous.get("/f/" + "x" * 43).status_code == 404

        assert client.delete(f"/api/attachments/{attachment['id']}").status_code == 204
        assert anonymous.get(f"/f/{attachment['public_token']}").status_code == 404


def test_public_response_does_not_leak_paths(client, admin, attachment_root):
    admin_login(client)
    customer, attachment = create_with_document(client)
    anonymous = TestClient(client.app)
    with anonymous:
        response = anonymous.get(f"/f/{attachment['public_token']}")
        body = response.content
        assert customer["full_name"].encode() not in body
        assert b"attachments/" not in body
        assert str(customer["id"]).encode() not in body
