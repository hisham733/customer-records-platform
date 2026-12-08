from __future__ import annotations

from sqlalchemy import func, select

from app.models.audit_event import AuditEvent
from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.data_quality_data import add_customer

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_summary_duplicates_and_missing_are_read_only(client, db, admin):
    add_customer(db, admin, house="91-1", name="أحمد", block="4", documents=1)
    add_customer(db, admin, house="91-2", name="احمد", block="4")
    add_customer(db, admin, house="92", name="بلوك", block="5")

    admin_login(client)
    before_audit = db.execute(select(func.count(AuditEvent.id))).scalar_one()
    summary = client.get("/api/data-quality/summary")
    assert summary.status_code == 200
    assert summary.json()["total_customers"] == 3
    assert summary.json()["duplicate_groups"] == 1
    assert summary.json()["missing_block_customers"] == 0
    assert summary.json()["invalid_house_customers"] == 0
    assert summary.json()["unknown_name_customers"] == 0

    duplicates = client.get("/api/data-quality/duplicates")
    assert duplicates.status_code == 200
    assert duplicates.json()["total"] == 1
    assert len(duplicates.json()["items"][0]["members"]) == 2
    assert duplicates.json()["items"][0]["members"][0]["attachment_count"] == 1

    missing = client.get("/api/data-quality/missing-block")
    assert missing.status_code == 200
    assert missing.json()["total"] == 0

    invalid = client.get("/api/data-quality/invalid-houses")
    assert invalid.status_code == 200
    assert invalid.json()["total"] == 0

    after_audit = db.execute(select(func.count(AuditEvent.id))).scalar_one()
    assert after_audit == before_audit


def test_unknown_name_customers_are_counted(client, db, admin):
    add_customer(db, admin, house="93", name="غير معروف", block="6")
    add_customer(db, admin, house="94", name="Real Name", block="6")
    add_customer(db, admin, house="95", name="غير معروف", block="6")

    admin_login(client)
    summary = client.get("/api/data-quality/summary")
    assert summary.status_code == 200
    assert summary.json()["unknown_name_customers"] == 2
    assert summary.json()["duplicate_groups"] == 0
    assert summary.json()["total_customers"] == 3
    assert client.get("/api/data-quality/duplicates").json()["total"] == 0


def test_data_quality_is_admin_only(client, db, admin):
    admin_login(client)
    make_user(
        db,
        username="quality-user",
        password="quality-pass-123",
        permissions=["data_quality.view"],
    )
    assert login(client, "quality-user", "quality-pass-123").status_code == 200
    assert client.get("/api/data-quality/summary").status_code == 403
    assert client.get("/api/data-quality/duplicates").status_code == 403
    assert client.get("/api/data-quality/missing-block").status_code == 403
    assert client.get("/api/data-quality/invalid-houses").status_code == 403


def test_invalid_house_numbers_are_listed(client, db, admin):
    from app.models.customer import Customer
    from app.services.blocks import block_sort_key
    from app.services.house_number import house_number_sort_key

    db.add(
        Customer(
            canonical_house_number="A-1",
            raw_house_number="A-1",
            house_number_sort_key=house_number_sort_key("A-1"),
            full_name="Legacy Letter",
            block="4",
            block_sort_key=block_sort_key("4"),
        )
    )
    db.commit()

    admin_login(client)
    summary = client.get("/api/data-quality/summary").json()
    assert summary["invalid_house_customers"] == 1

    invalid = client.get("/api/data-quality/invalid-houses")
    assert invalid.status_code == 200
    body = invalid.json()
    assert body["total"] == 1
    assert body["items"][0]["canonical_house_number"] == "A-1"
    assert body["items"][0]["block"] == "4"
