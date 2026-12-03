from __future__ import annotations

import io

import pytest

from app.models.customer import Customer
from app.services.attachments import store_one
from app.services.file_types import MAX_FILE_SIZE, RejectedFile
from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.attachment_data import JPEG_BYTES, sized_pdf, upload_files

pytestmark = requires_db


class FakeUpload:
    def __init__(self, filename: str, data: bytes) -> None:
        self.filename = filename
        self.file = io.BytesIO(data)


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def make_customer(client) -> dict:
    response = client.post(
        "/api/customers",
        json={"raw_house_number": "50", "full_name": "Size Tester", "block": "1"},
    )
    return response.json()


def upload(client, customer_id, filename, data):
    return client.post(
        f"/api/customers/{customer_id}/attachments",
        files=upload_files((filename, data, "application/pdf")),
        data={"source_type": "upload"},
    )


def test_exact_boundary_is_accepted(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    response = upload(client, customer["id"], "exact.pdf", sized_pdf(MAX_FILE_SIZE))
    assert response.status_code == 200
    body = response.json()
    assert body["stored_count"] == 1
    attachment = body["results"][0]["attachment"]
    assert attachment["file_size_bytes"] == MAX_FILE_SIZE
    assert len(list(attachment_root.rglob("*.*"))) == 1


def test_one_byte_over_is_rejected(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    response = upload(client, customer["id"], "over.pdf", sized_pdf(MAX_FILE_SIZE + 1))
    assert response.status_code == 200
    body = response.json()
    assert body["stored_count"] == 0
    assert body["results"][0]["code"] == "file_too_large"
    assert list(attachment_root.rglob("*.*")) == []


def test_wrong_signature_is_rejected(client, admin, attachment_root):
    admin_login(client)
    customer = make_customer(client)
    response = upload(client, customer["id"], "fake.pdf", JPEG_BYTES)
    body = response.json()
    assert body["stored_count"] == 0
    assert body["results"][0]["code"] == "file_type_not_allowed"


def test_database_failure_removes_the_stored_file(client, db, admin, attachment_root, monkeypatch):
    admin_login(client)
    customer_data = make_customer(client)
    customer = db.get(Customer, customer_data["id"])
    assert customer is not None

    def explode():
        raise RuntimeError("simulated commit failure")

    monkeypatch.setattr(db, "commit", explode)

    with pytest.raises(RejectedFile) as excinfo:
        store_one(
            db,
            customer,
            FakeUpload("a.pdf", b"%PDF-1.4\n%test\n"),
            label=None,
            source_type="upload",
            uploader_id=admin.id,
        )
    assert excinfo.value.code == "storage_error"
    assert list(attachment_root.rglob("*.*")) == []
