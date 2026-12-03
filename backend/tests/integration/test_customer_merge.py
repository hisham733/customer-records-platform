from __future__ import annotations

import pytest
from sqlalchemy import select

from app.models.audit_event import AuditEvent
from app.models.customer import Customer
from app.services import audit
from app.services import customer_merge as service
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.attachment_data import PDF_BYTES, upload_files

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def create(client, house: str, name: str, **extra):
    payload = {"raw_house_number": house, "full_name": name, "block": "1"}
    payload.update(extra)
    response = client.post("/api/customers", json=payload)
    assert response.status_code == 201, response.json()
    return response.json()


def test_customer_merge_moves_docs_and_preserves_target(client, db, admin, attachment_root):
    admin_login(client)
    target = create(
        client,
        "41",
        "الهدف",
        block="A",
        notes="ملاحظة الهدف",
        extra_fields={"a": "target", "shared": "target"},
    )
    source = create(
        client,
        "41-1",
        "المصدر",
        block="B",
        notes="ملاحظة المصدر",
        extra_fields={"b": "source", "shared": "source"},
    )
    upload = client.post(
        f"/api/customers/{source['id']}/attachments",
        files=upload_files(("source.pdf", PDF_BYTES, "application/pdf")),
    ).json()["results"][0]["attachment"]
    public_url = upload["public_url"]

    response = client.post(
        f"/api/customers/{target['id']}/merge",
        json={"source_id": source["id"], "confirmation": "B/41-1"},
    )
    assert response.status_code == 200, response.json()
    body = response.json()
    assert body["target"]["canonical_house_number"] == "41"
    assert body["target"]["full_name"] == "الهدف"
    assert body["moved_attachments"] == 1

    merged = client.get(f"/api/customers/{target['id']}").json()
    assert merged["notes"].startswith("ملاحظة الهدف")
    assert "ملاحظة المصدر" in merged["notes"]
    assert "— من السجل 41-1" in merged["notes"]
    assert merged["extra_fields"] == {"a": "target", "b": "source", "shared": "target"}

    assert client.get(f"/api/customers/{source['id']}").status_code == 404
    assert client.get(public_url).status_code == 200
    assert [item["id"] for item in client.get(
        f"/api/customers/{target['id']}/attachments"
    ).json()["items"]] == [upload["id"]]

    event = db.execute(
        select(AuditEvent).where(AuditEvent.action == "customer.merged")
    ).scalar_one()
    assert event.audit_metadata["source_house_number"] == "41-1"
    assert event.audit_metadata["target_house_number"] == "41"
    assert event.audit_metadata["attachment_count"] == 1
    assert "ملاحظة" not in str(event.audit_metadata)


def test_merge_rejects_same_wrong_confirmation_and_non_admin(client, db, admin):
    admin_login(client)
    target = create(client, "42", "هدف")
    source = create(client, "42-1", "مصدر")
    assert client.post(
        f"/api/customers/{target['id']}/merge",
        json={"source_id": target["id"], "confirmation": "42"},
    ).status_code == 422
    assert client.post(
        f"/api/customers/{target['id']}/merge",
        json={"source_id": source["id"], "confirmation": "wrong"},
    ).status_code == 422

    make_user(db, username="merge-plain", password="merge-plain-123")
    assert login(client, "merge-plain", "merge-plain-123").status_code == 200
    assert client.post(
        f"/api/customers/{target['id']}/merge",
        json={"source_id": source["id"], "confirmation": "1/42-1"},
    ).status_code == 403


def test_merge_rolls_back_on_audit_failure(db, admin, attachment_root):
    target = Customer(
        canonical_house_number="43",
        raw_house_number="43",
        house_number_sort_key="x",
        full_name="هدف",
        block="1",
        block_sort_key="A000000000001|1",
        notes="هدف",
        created_by=admin.id,
    )
    source = Customer(
        canonical_house_number="43-1",
        raw_house_number="43-1",
        house_number_sort_key="y",
        full_name="مصدر",
        block="1",
        block_sort_key="A000000000001|1",
        notes="مصدر",
        created_by=admin.id,
    )
    db.add_all([target, source])
    db.commit()
    db.refresh(target)
    db.refresh(source)

    def fail(*args, **kwargs):
        raise RuntimeError("audit failed")

    original = audit.record
    audit.record = fail
    try:
        with pytest.raises(RuntimeError):
            service.merge_customer(
                db,
                target_id=target.id,
                source_id=source.id,
                confirmation="1/43-1",
                actor=admin,
            )
    finally:
        audit.record = original
    db.rollback()
    assert db.get(Customer, source.id) is not None


def test_second_merge_of_same_source_is_conflict(client, db, admin):
    admin_login(client)
    target = create(client, "44", "هدف")
    source = create(client, "44-1", "مصدر")
    first = client.post(
        f"/api/customers/{target['id']}/merge",
        json={"source_id": source["id"], "confirmation": "1/44-1"},
    )
    assert first.status_code == 200
    second = client.post(
        f"/api/customers/{target['id']}/merge",
        json={"source_id": source["id"], "confirmation": "1/44-1"},
    )
    assert second.status_code in {404, 409}
