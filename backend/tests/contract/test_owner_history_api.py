from __future__ import annotations

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db
from tests.helpers.attachment_data import PDF_BYTES, upload_files

pytestmark = requires_db


def admin_login(client) -> None:
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def make_customer(client, house: str = "41", name: str = "Ali") -> dict:
    response = client.post(
        "/api/customers",
        json={"raw_house_number": house, "full_name": name, "block": "1"},
    )
    assert response.status_code == 201
    return response.json()


def history(client, q: str | None = None) -> list[dict]:
    params = {"q": q} if q else {}
    response = client.get("/api/customers/owner-history", params=params)
    assert response.status_code == 200
    return response.json()["items"]


def test_owner_change_records_history_and_audit(client, admin):
    admin_login(client)
    customer = make_customer(client)

    response = client.post(
        f"/api/customers/{customer['id']}/owner", json={"owner_name": "Omar"}
    )
    assert response.status_code == 200
    assert response.json()["full_name"] == "Omar"

    items = history(client)
    assert [item["action"] for item in items] == ["changed"]
    assert items[0]["owner_name"] == "Omar"
    assert items[0]["previous_name"] == "Ali"

    events = client.get(
        "/api/audit/events", params={"action": "customer.owner_changed"}
    ).json()["items"]
    assert len(events) == 1
    assert events[0]["metadata"]["previous_owner"] == "Ali"
    assert events[0]["metadata"]["new_owner"] == "Omar"
    assert events[0]["metadata"]["action"] == "changed"


def test_restoring_a_previous_owner_is_marked_restored(client, admin):
    admin_login(client)
    customer = make_customer(client)
    assert (
        client.post(
            f"/api/customers/{customer['id']}/owner", json={"owner_name": "Omar"}
        ).status_code
        == 200
    )
    restored = client.post(
        f"/api/customers/{customer['id']}/owner", json={"owner_name": "Ali"}
    )
    assert restored.status_code == 200
    assert restored.json()["full_name"] == "Ali"

    items = history(client)
    assert [item["action"] for item in items] == ["restored", "changed"]
    assert items[0]["previous_name"] == "Omar"
    assert items[0]["owner_name"] == "Ali"


def test_name_edit_via_patch_also_writes_history(client, admin):
    admin_login(client)
    customer = make_customer(client)
    response = client.patch(
        f"/api/customers/{customer['id']}", json={"full_name": "Salem"}
    )
    assert response.status_code == 200
    items = history(client)
    assert items[0]["action"] == "changed"
    assert items[0]["owner_name"] == "Salem"
    assert items[0]["previous_name"] == "Ali"


def test_owner_change_validation_and_permissions(client, db, admin):
    admin_login(client)
    customer = make_customer(client)

    blank = client.post(f"/api/customers/{customer['id']}/owner", json={"owner_name": " "})
    assert blank.status_code == 422
    unchanged = client.post(
        f"/api/customers/{customer['id']}/owner", json={"owner_name": "Ali"}
    )
    assert unchanged.status_code == 422
    missing = client.post(
        "/api/customers/00000000-0000-0000-0000-000000000000/owner",
        json={"owner_name": "Omar"},
    )
    assert missing.status_code == 404

    make_user(
        db,
        username="owner-view",
        password="owner-view-pass-1",
        permissions=["customers.view"],
    )
    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "owner-view", "owner-view-pass-1").status_code == 200
    denied = client.post(
        f"/api/customers/{customer['id']}/owner", json={"owner_name": "Omar"}
    )
    assert denied.status_code == 403
    assert denied.json()["context"]["missing_permission"] == "customers.edit"
    assert client.get("/api/customers/owner-history").status_code == 200


def test_customers_table_returns_counts_and_extra_keys(client, admin, attachment_root):
    admin_login(client)
    first = client.post(
        "/api/customers",
        json={
            "raw_house_number": "80",
            "full_name": "First",
            "block": "1",
            "phone": "123456",
            "extra_fields": {"unit": "A"},
        },
    ).json()
    second = make_customer(client, "81", "Second")
    upload = client.post(
        f"/api/customers/{first['id']}/attachments",
        files=upload_files(("receipt.pdf", PDF_BYTES, "application/pdf")),
        data={"source_type": "upload"},
    )
    assert upload.status_code == 200

    response = client.get("/api/customers/table")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert body["extra_keys"] == ["unit"]
    assert body["items"][0]["phone"] == "123456"
    assert [row["canonical_house_number"] for row in body["items"]] == ["80", "81"]
    assert body["items"][0]["attachment_count"] == 1
    assert body["items"][1]["attachment_count"] == 0
    assert body["items"][0]["full_name"] == "First"
    assert second["full_name"] == "Second"


def test_owner_history_search_matches_house_and_owner(client, admin):
    admin_login(client)
    first = make_customer(client, "80", "First Owner")
    make_customer(client, "81", "Second Owner")
    assert (
        client.post(
            f"/api/customers/{first['id']}/owner", json={"owner_name": "Replacement"}
        ).status_code
        == 200
    )

    assert len(history(client, q="80")) == 1
    assert len(history(client, q="Replacement")) == 1
    assert len(history(client, q="Second Owner")) == 0


def register(client, q: str | None = None) -> list[dict]:
    params = {"q": q} if q else {}
    response = client.get("/api/customers/owners", params=params)
    assert response.status_code == 200
    return response.json()["items"]


def test_owner_register_lists_every_owner_and_hides_unchanged(client, admin):
    admin_login(client)
    customer = make_customer(client, "80", "Ali")
    for name in ("Omar", "Salem", "Ali"):
        response = client.post(
            f"/api/customers/{customer['id']}/owner", json={"owner_name": name}
        )
        assert response.status_code == 200
    make_customer(client, "81", "Never Changed")

    items = register(client)
    assert len(items) == 1
    house = items[0]
    assert house["house_number"] == "80"
    assert house["current_owner"] == "Ali"
    assert house["changes"] == 3
    names = {owner["name"] for owner in house["owners"]}
    assert names == {"Ali", "Omar", "Salem"}
    current = [owner for owner in house["owners"] if owner["is_current"]]
    assert [owner["name"] for owner in current] == ["Ali"]

    assert len(register(client, q="Omar")) == 1
    assert len(register(client, q="80")) == 1
    assert register(client, q="81") == []
