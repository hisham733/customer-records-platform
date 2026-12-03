from __future__ import annotations

from sqlalchemy import func, select

from app.models.attachment import Attachment
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.attachment_data import PDF_BYTES, upload_files

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def create_and_upload(client) -> tuple[dict, list[dict]]:
    customer = client.post(
        "/api/customers",
        json={"raw_house_number": "60", "full_name": "Cascade Tester", "block": "1"},
    ).json()
    result = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(
            ("one.pdf", PDF_BYTES, "application/pdf"),
            ("two.pdf", PDF_BYTES, "application/pdf"),
        ),
        data={"source_type": "upload"},
    ).json()
    return customer, [item["attachment"] for item in result["results"]]


def files_for(attachment_root, customer_id):
    return list((attachment_root / customer_id).rglob("*.*"))


def test_deleting_customer_removes_rows_and_files(client, db, admin, attachment_root):
    admin_login(client)
    customer, attachments = create_and_upload(client)
    assert len(attachments) == 2
    assert len(files_for(attachment_root, customer["id"])) == 2

    response = client.delete(f"/api/customers/{customer['id']}")
    assert response.status_code == 204
    assert client.get(f"/api/customers/{customer['id']}").status_code == 404
    assert files_for(attachment_root, customer["id"]) == []
    remaining = db.execute(select(func.count(Attachment.id))).scalar_one()
    assert remaining == 0


def test_deleting_customer_with_documents_requires_attachment_permission(
    client, db, admin, attachment_root
):
    admin_login(client)
    customer, _attachments = create_and_upload(client)
    make_user(
        db,
        username="customerdeleter",
        password="customer-delete-pass-1",
        permissions=["customers.delete"],
    )

    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "customerdeleter", "customer-delete-pass-1").status_code == 200

    response = client.delete(f"/api/customers/{customer['id']}")
    assert response.status_code == 403
    assert response.json()["context"]["missing_permission"] == "attachments.delete"
    assert len(files_for(attachment_root, customer["id"])) == 2

    assert client.post("/api/auth/logout").status_code == 204
    admin_login(client)
    assert client.get(f"/api/customers/{customer['id']}").status_code == 200
