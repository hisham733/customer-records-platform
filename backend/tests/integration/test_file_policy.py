from __future__ import annotations

from app.excel.legacy_ingestion import ingest_legacy_file
from app.schemas.app_settings import SettingsUpdate
from app.services import app_settings as app_settings_service
from app.services.file_types import FilePolicy
from tests.conftest import ADMIN_PASSWORD, login, requires_db
from tests.helpers.attachment_data import DOC_BYTES, sized_pdf, upload_files

pytestmark = requires_db

ALL = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".doc", ".docx", ".xls", ".xlsx"]


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def set_policy(db, admin, *, max_mb=30, extensions=None):
    settings = app_settings_service.update_settings(
        db,
        actor=admin,
        payload=SettingsUpdate(
            app_name="سجل العملاء",
            app_short_name="السجل",
            allowed_extensions=extensions or ALL,
            max_file_size_mb=max_mb,
        ),
    )
    return FilePolicy(
        allowed_extensions=frozenset(settings.allowed_extensions),
        max_file_size_bytes=settings.max_file_size_bytes,
    )


def create_customer(client, admin):
    admin_login(client)
    return client.post(
        "/api/customers",
        json={"raw_house_number": "91", "full_name": "سياسة", "block": "1"},
    ).json()


def test_upload_uses_active_limit_and_type_policy(client, db, admin, attachment_root):
    customer = create_customer(client, admin)
    set_policy(db, admin, max_mb=5)
    accepted = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(("five.pdf", sized_pdf(5 * 1_048_576), "application/pdf")),
    )
    assert accepted.status_code == 200, accepted.json()
    rejected = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(("six.pdf", sized_pdf(6 * 1_048_576), "application/pdf")),
    )
    assert rejected.status_code == 200
    assert rejected.json()["results"][0]["status"] == "rejected"
    assert rejected.json()["results"][0]["code"] == "file_too_large"

    set_policy(db, admin, max_mb=5, extensions=[".pdf"])
    doc = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(("old.doc", DOC_BYTES, "application/msword")),
    )
    assert doc.status_code == 200
    assert doc.json()["results"][0]["code"] == "file_type_not_allowed"


def test_existing_attachment_survives_lower_limit(client, db, admin, attachment_root):
    customer = create_customer(client, admin)
    large = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(("large.pdf", sized_pdf(6 * 1_048_576), "application/pdf")),
    ).json()["results"][0]["attachment"]
    set_policy(db, admin, max_mb=5)
    assert client.get(f"/api/attachments/{large['id']}/download").status_code == 200


def test_legacy_file_uses_policy_and_continues(db, admin, tmp_path):
    # The import service is exercised directly; the API row is not required for this check.
    from app.models.customer import Customer
    from app.services.house_number import house_number_sort_key

    customer = Customer(
        canonical_house_number="92",
        raw_house_number="92",
        block="1",
        block_sort_key="A000000000001|1",
        house_number_sort_key=house_number_sort_key("92"),
        full_name="قديم",
        created_by=admin.id,
    )
    db.add(customer)
    db.commit()
    path = tmp_path / "big.pdf"
    path.write_bytes(sized_pdf(6 * 1_048_576))
    policy = FilePolicy(frozenset(ALL), 5 * 1_048_576)
    attachment, issue = ingest_legacy_file(
        db,
        customer=customer,
        source_path=path,
        header="Rent Receipt",
        uploader_id=admin.id,
        policy=policy,
    )
    assert attachment is None
    assert issue is not None
    assert issue[0] == "file_too_large"
    assert "5" in issue[1]


def test_one_mb_boundary(client, db, admin, attachment_root):
    customer = create_customer(client, admin)
    set_policy(db, admin, max_mb=1)
    accepted = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(("one.pdf", sized_pdf(1_048_576), "application/pdf")),
    )
    assert accepted.status_code == 200
    rejected = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(("one-plus.pdf", sized_pdf(1_048_577), "application/pdf")),
    )
    assert rejected.status_code == 200
    assert rejected.json()["results"][0]["status"] == "rejected"


def test_existing_disabled_type_still_downloads(client, db, admin, attachment_root):
    customer = create_customer(client, admin)
    document = client.post(
        f"/api/customers/{customer['id']}/attachments",
        files=upload_files(("existing.doc", DOC_BYTES, "application/msword")),
    )
    assert document.status_code == 200
    attachment = document.json()["results"][0]["attachment"]
    set_policy(db, admin, max_mb=5, extensions=[".pdf"])
    assert client.get(f"/api/attachments/{attachment['id']}/download").status_code == 200
