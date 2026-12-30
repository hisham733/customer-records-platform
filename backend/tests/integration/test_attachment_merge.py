from __future__ import annotations

from sqlalchemy import select

from app.models.audit_event import AuditEvent
from app.schemas.app_settings import SettingsUpdate
from app.services import app_settings as app_settings_service
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.attachment_data import DOCX_BYTES, upload_files
from tests.helpers.merge_data import encrypted_pdf_bytes, image_bytes, pdf_bytes

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def create_customer(client, house: str = "51"):
    response = client.post(
        "/api/customers",
        json={"raw_house_number": house, "full_name": "دمج", "block": "1"},
    )
    assert response.status_code == 201, response.json()
    return response.json()


def upload(client, customer_id: str, filename: str, content: bytes, mime: str):
    response = client.post(
        f"/api/customers/{customer_id}/attachments",
        files=upload_files((filename, content, mime)),
    )
    assert response.status_code == 200, response.json()
    result = response.json()["results"][0]
    assert result["status"] == "stored", result
    return result["attachment"]


def test_merge_pdf_and_image_in_requested_order(client, db, admin, attachment_root):
    admin_login(client)
    customer = create_customer(client)
    first = upload(client, customer["id"], "first.pdf", pdf_bytes(pages=2), "application/pdf")
    second = upload(client, customer["id"], "photo.png", image_bytes("PNG"), "image/png")
    third = upload(client, customer["id"], "last.pdf", pdf_bytes(pages=1), "application/pdf")

    response = client.post(
        f"/api/customers/{customer['id']}/attachments/merge",
        json={"attachment_ids": [first["id"], second["id"], third["id"]], "label": "مجموعة"},
    )
    assert response.status_code == 201, response.json()
    body = response.json()
    assert body["pages"] == 4
    assert body["attachment"]["source_type"] == "merge"
    assert body["attachment"]["label"] == "مجموعة"
    assert body["attachment"]["mime_type"] == "application/pdf"
    assert body["source_ids"] == [first["id"], second["id"], third["id"]]

    items = client.get(f"/api/customers/{customer['id']}/attachments").json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == body["attachment"]["id"]
    assert {first["id"], second["id"], third["id"]}.isdisjoint({item["id"] for item in items})
    assert client.get(first["public_url"]).status_code == 404
    assert client.get(second["public_url"]).status_code == 404
    assert client.get(third["public_url"]).status_code == 404
    assert len(list(attachment_root.rglob("*.*"))) == 1

    event = db.execute(
        select(AuditEvent).where(AuditEvent.action == "attachment.merged")
    ).scalar_one()
    assert event.audit_metadata["pages"] == 4
    assert event.audit_metadata["label"] == "مجموعة"


def test_merge_permissions_and_bounds(client, db, admin, attachment_root):
    admin_login(client)
    customer = create_customer(client, "52")
    first = upload(client, customer["id"], "a.pdf", pdf_bytes(), "application/pdf")
    second = upload(client, customer["id"], "b.pdf", pdf_bytes(), "application/pdf")

    too_few = client.post(
        f"/api/customers/{customer['id']}/attachments/merge",
        json={"attachment_ids": [first["id"]]},
    )
    assert too_few.status_code == 422
    assert too_few.json()["context"]["errors"][0]["code"] == "too_few_files"

    make_user(
        db,
        username="merge-only",
        password="merge-only-123",
        permissions=["attachments.merge"],
    )
    assert login(client, "merge-only", "merge-only-123").status_code == 200
    assert client.post(
        f"/api/customers/{customer['id']}/attachments/merge",
        json={"attachment_ids": [first["id"], second["id"]]},
    ).status_code == 403


def test_merge_rejects_unsupported_encrypted_and_other_customer(
    client, db, admin, attachment_root
):
    admin_login(client)
    customer = create_customer(client, "53")
    other = create_customer(client, "54")
    pdf = upload(client, customer["id"], "a.pdf", pdf_bytes(), "application/pdf")
    docx = upload(
        client,
        customer["id"],
        "a.docx",
        DOCX_BYTES,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    other_pdf = upload(client, other["id"], "b.pdf", pdf_bytes(), "application/pdf")

    unsupported = client.post(
        f"/api/customers/{customer['id']}/attachments/merge",
        json={"attachment_ids": [pdf["id"], docx["id"]]},
    )
    assert unsupported.status_code == 422
    assert unsupported.json()["context"]["errors"][0]["code"] == "unsupported_type"

    ownership = client.post(
        f"/api/customers/{customer['id']}/attachments/merge",
        json={"attachment_ids": [pdf["id"], other_pdf["id"]]},
    )
    assert ownership.status_code == 422
    assert ownership.json()["context"]["errors"][0]["code"] == "attachment_not_found"

    encrypted = upload(
        client,
        customer["id"],
        "secret.pdf",
        encrypted_pdf_bytes(),
        "application/pdf",
    )
    encrypted_merge = client.post(
        f"/api/customers/{customer['id']}/attachments/merge",
        json={"attachment_ids": [pdf["id"], encrypted["id"]]},
    )
    assert encrypted_merge.status_code == 422
    assert encrypted_merge.json()["context"]["errors"][0]["code"] == "encrypted_pdf"


def test_merge_rejects_when_pdf_disabled(client, db, admin, attachment_root):
    admin_login(client)
    customer = create_customer(client, "55")
    first = upload(client, customer["id"], "a.pdf", pdf_bytes(), "application/pdf")
    second = upload(client, customer["id"], "b.pdf", pdf_bytes(), "application/pdf")
    settings = app_settings_service.get_or_create_default(db)
    app_settings_service.update_settings(
        db,
        actor=admin,
        payload=SettingsUpdate(
            app_name=settings.app_name,
            app_short_name=settings.app_short_name,
            allowed_extensions=[item for item in settings.allowed_extensions if item != ".pdf"],
            max_file_size_mb=30,
        ),
    )

    response = client.post(
        f"/api/customers/{customer['id']}/attachments/merge",
        json={"attachment_ids": [first["id"], second["id"]]},
    )
    assert response.status_code == 422
    assert response.json()["context"]["errors"][0]["code"] == "pdf_disabled"
