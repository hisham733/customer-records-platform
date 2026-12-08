from __future__ import annotations

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.attachment_data import PDF_BYTES, upload_files

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def make_customer(client, house: str, name: str) -> dict:
    return client.post(
        "/api/customers",
        json={"raw_house_number": house, "full_name": name, "block": "1"},
    ).json()


def upload(client, customer_id: str, filename: str = "receipt.pdf"):
    return client.post(
        f"/api/customers/{customer_id}/attachments",
        files=upload_files((filename, PDF_BYTES, "application/octet-stream")),
        data={"source_type": "upload"},
    )


def test_admin_overview_values(client, admin, attachment_root):
    admin_login(client)
    first = make_customer(client, "80", "First Resident")
    second = make_customer(client, "81", "Second Resident")
    assert upload(client, first["id"]).status_code == 200
    assert upload(client, second["id"]).status_code == 200

    body = client.get("/api/overview").json()

    assert body["customers_total"] == 2
    assert body["documents_total"] == 2
    assert body["storage_bytes"] == len(PDF_BYTES) * 2
    assert body["uploads_this_week"] == 2
    trends = body["trends"]
    assert len(trends["customers"]) == 8
    assert len(trends["documents"]) == 8
    assert len(trends["storage"]) == 8
    assert len(trends["uploads"]) == 7
    assert trends["customers"][-1] == 2
    assert trends["documents"][-1] == 2
    assert trends["storage"][-1] == len(PDF_BYTES) * 2
    assert sum(trends["uploads"]) == 2
    assert len(body["recent_customers"]) == 2
    assert {row["canonical_house_number"] for row in body["recent_customers"]} == {
        "80",
        "81",
    }
    assert body["recent_customers"][0]["attachment_count"] == 1
    assert body["activity"] is not None
    data_quality = body["data_quality"]
    assert data_quality["total_customers"] == 2
    assert data_quality["duplicate_groups"] == 0
    assert data_quality["duplicate_customers"] == 0
    assert data_quality["missing_block_customers"] == 0
    assert data_quality["invalid_house_customers"] == 0
    assert data_quality["unknown_name_customers"] == 0
    assert body["backup"] is not None
    assert body["last_import"] is None


def test_clerk_overview_hides_admin_sections(client, db, admin):
    make_user(
        db,
        username="clerk",
        password="clerk-pass-1234",
        permissions=["customers.view", "attachments.view"],
    )
    assert login(client, "clerk", "clerk-pass-1234").status_code == 200

    body = client.get("/api/overview").json()

    assert body["customers_total"] == 0
    assert body["documents_total"] == 0
    assert body["trends"] == {
        "customers": [0] * 8,
        "documents": [0] * 8,
        "storage": [0] * 8,
        "uploads": [0] * 7,
    }
    assert body["activity"] is None
    assert body["data_quality"] is None
    assert body["backup"] is None
    assert body["last_import"] is None
