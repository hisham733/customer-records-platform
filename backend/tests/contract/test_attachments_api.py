from __future__ import annotations

import uuid

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.attachment_data import DOCX_BYTES, JPEG_BYTES, PDF_BYTES, upload_files

pytestmark = requires_db


def admin_login(client) -> None:
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def make_customer(client) -> dict:
    response = client.post(
        "/api/customers",
        json={"raw_house_number": "43-6", "full_name": "Ali bin Ahmad", "block": "1"},
    )
    assert response.status_code == 201
    return response.json()


def upload(client, customer_id, items, label=None, source="upload"):
    data = {"source_type": source}
    if label is not None:
        data["label"] = label
    return client.post(
        f"/api/customers/{customer_id}/attachments", files=items, data=data
    )


def test_mixed_batch_reports_each_file(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)

    response = upload(
        client,
        customer["id"],
        upload_files(
            ("receipt.pdf", PDF_BYTES, "application/pdf"),
            ("photo.jpg", JPEG_BYTES, "image/jpeg"),
            ("tool.exe", b"MZ\x90\x00", "application/octet-stream"),
            ("empty.pdf", b"", "application/pdf"),
        ),
        label="Rent documents",
    )
    assert response.status_code == 200, response.json()
    body = response.json()
    assert body["stored_count"] == 2
    assert body["rejected_count"] == 2
    codes = {
        result["filename"]: result.get("code")
        for result in body["results"]
        if result["status"] == "rejected"
    }
    assert codes["tool.exe"] == "file_type_not_allowed"
    assert codes["empty.pdf"] == "empty_file"

    listing = client.get(f"/api/customers/{customer['id']}/attachments")
    assert listing.status_code == 200
    items = listing.json()["items"]
    assert len(items) == 2
    assert all(item["label"] == "Rent documents" for item in items)
    assert all(item["uploaded_by_name"] == "Office Admin" for item in items)
    assert all(item["public_url"].startswith("/f/") for item in items)


def test_download_inline_and_delete(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    result = upload(
        client, customer["id"], upload_files(("receipt.pdf", PDF_BYTES, "application/pdf"))
    ).json()
    attachment = result["results"][0]["attachment"]

    download = client.get(f"/api/attachments/{attachment['id']}/download")
    assert download.status_code == 200
    assert download.content == PDF_BYTES
    assert download.headers["content-type"].startswith("application/pdf")
    assert "inline" in download.headers["content-disposition"]

    assert client.delete(f"/api/attachments/{attachment['id']}").status_code == 204
    assert client.get(f"/api/attachments/{attachment['id']}/download").status_code == 404
    assert client.get(f"/api/customers/{customer['id']}/attachments").json()["items"] == []


def test_office_download_is_attachment(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    result = upload(
        client,
        customer["id"],
        upload_files(("contract.docx", DOCX_BYTES, "application/octet-stream")),
    ).json()
    attachment = result["results"][0]["attachment"]
    download = client.get(f"/api/attachments/{attachment['id']}/download")
    assert download.status_code == 200
    assert "attachment" in download.headers["content-disposition"]


def test_scanner_source_is_recorded(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    result = upload(
        client,
        customer["id"],
        upload_files(("scan.pdf", PDF_BYTES, "application/pdf")),
        label="Scanned contract",
        source="camera_scan",
    ).json()
    attachment = result["results"][0]["attachment"]
    assert attachment["source_type"] == "camera_scan"
    assert attachment["label"] == "Scanned contract"


def test_invalid_source_and_long_label_are_422(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    bad_source = upload(
        client,
        customer["id"],
        upload_files(("a.pdf", PDF_BYTES, "application/pdf")),
        source="email",
    )
    assert bad_source.status_code == 422

    long_label = upload(
        client,
        customer["id"],
        upload_files(("a.pdf", PDF_BYTES, "application/pdf")),
        label="x" * 101,
    )
    assert long_label.status_code == 422


def test_attachment_permissions(client, db, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    upload(client, customer["id"], upload_files(("a.pdf", PDF_BYTES, "application/pdf")))

    make_user(
        db,
        username="docview",
        password="doc-view-pass-1",
        permissions=["attachments.view"],
    )
    make_user(
        db,
        username="custview",
        password="cust-view-pass-1",
        permissions=["customers.view"],
    )

    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "docview", "doc-view-pass-1").status_code == 200
    assert client.get(f"/api/customers/{customer['id']}/attachments").status_code == 200
    refused = upload(
        client, customer["id"], upload_files(("b.pdf", PDF_BYTES, "application/pdf"))
    )
    assert refused.status_code == 403
    assert refused.json()["context"]["missing_permission"] == "attachments.upload"

    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "custview", "cust-view-pass-1").status_code == 200
    hidden = client.get(f"/api/customers/{customer['id']}/attachments")
    assert hidden.status_code == 403
    assert hidden.json()["context"]["missing_permission"] == "attachments.view"


def test_share_is_audited_with_attachment_details(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    attachment = upload(
        client, customer["id"], upload_files(("receipt.pdf", PDF_BYTES, "application/pdf"))
    ).json()["results"][0]["attachment"]

    response = client.post(
        f"/api/attachments/{attachment['id']}/shared",
        json={"channel": "whatsapp", "outcome": "shared"},
    )
    assert response.status_code == 204

    events = client.get(
        "/api/audit/events", params={"action": "attachment.shared"}
    ).json()["items"]
    assert len(events) == 1
    event = events[0]
    assert event["entity"] == {"type": "attachment", "id": attachment["id"]}
    assert event["actor"]["username"] == "admin"
    assert event["metadata"]["channel"] == "whatsapp"
    assert event["metadata"]["outcome"] == "shared"
    assert event["metadata"]["filename"] == "receipt.pdf"
    assert event["metadata"]["size_bytes"] == len(PDF_BYTES)
    assert event["metadata"]["mime_type"] == "application/pdf"
    assert event["metadata"]["customer_id"] == customer["id"]


def test_cancelled_share_uses_its_own_action(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    attachment = upload(
        client, customer["id"], upload_files(("receipt.pdf", PDF_BYTES, "application/pdf"))
    ).json()["results"][0]["attachment"]

    response = client.post(
        f"/api/attachments/{attachment['id']}/shared",
        json={"channel": "whatsapp", "outcome": "cancelled"},
    )
    assert response.status_code == 204

    shared = client.get(
        "/api/audit/events", params={"action": "attachment.shared"}
    ).json()["items"]
    cancelled = client.get(
        "/api/audit/events", params={"action": "attachment.share_cancelled"}
    ).json()["items"]
    assert shared == []
    assert len(cancelled) == 1
    assert cancelled[0]["metadata"]["outcome"] == "cancelled"


def test_share_validation_and_permissions(client, db, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    attachment = upload(
        client, customer["id"], upload_files(("receipt.pdf", PDF_BYTES, "application/pdf"))
    ).json()["results"][0]["attachment"]

    bad = client.post(
        f"/api/attachments/{attachment['id']}/shared",
        json={"channel": "whatsapp", "outcome": "sent"},
    )
    assert bad.status_code == 422

    missing = client.post(
        f"/api/attachments/{uuid.uuid4()}/shared", json={"channel": "whatsapp"}
    )
    assert missing.status_code == 404

    make_user(
        db,
        username="share-custview",
        password="share-cust-pass-1",
        permissions=["customers.view"],
    )
    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "share-custview", "share-cust-pass-1").status_code == 200
    denied = client.post(
        f"/api/attachments/{attachment['id']}/shared", json={"channel": "whatsapp"}
    )
    assert denied.status_code == 403
    assert denied.json()["context"]["missing_permission"] == "attachments.view"


def test_share_requires_login(client):
    response = client.post(
        f"/api/attachments/{uuid.uuid4()}/shared", json={"channel": "whatsapp"}
    )
    assert response.status_code == 401
