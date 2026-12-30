from __future__ import annotations

import pytest

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def admin_login(client) -> None:
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def create_customer(client, house="43 -- 6", name="Ali bin Ahmad", notes=None, block="1"):
    response = client.post(
        "/api/customers",
        json={
            "raw_house_number": house,
            "full_name": name,
            "block": block,
            "notes": notes,
        },
    )
    assert response.status_code == 201, response.json()
    return response.json()


def test_create_returns_the_normalized_house_number(client, admin):
    admin_login(client)
    customer = create_customer(client)
    assert customer["raw_house_number"] == "43-6"
    assert customer["canonical_house_number"] == "43-6"
    assert customer["created_by"] == str(admin.id)


def test_duplicate_is_refused_and_names_the_existing_customer(client, admin):
    admin_login(client)
    create_customer(client)
    duplicate = client.post(
        "/api/customers",
        json={"raw_house_number": "43-6", "full_name": "Other", "block": "1"},
    )
    assert duplicate.status_code == 409
    body = duplicate.json()
    assert body["code"] == "duplicate_house_number"
    assert body["context"]["existing_customer_name"] == "Ali bin Ahmad"


def test_leading_zero_variants_are_the_same_customer(client, admin):
    admin_login(client)
    created = create_customer(client, house="43 -- 6", name="Ali bin Ahmad")

    duplicate = client.post(
        "/api/customers",
        json={"raw_house_number": "043-06", "full_name": "Other", "block": "1"},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == "duplicate_house_number"

    by_query = client.get("/api/customers", params={"q": "043-6"}).json()
    assert [item["id"] for item in by_query["items"]] == [created["id"]]

    by_house = client.get("/api/customers", params={"house": "043-6"}).json()
    assert [item["id"] for item in by_house["items"]] == [created["id"]]


def test_list_is_naturally_ordered_and_paginated(client, admin):
    admin_login(client)
    for house in ["44-6", "41-1", "40", "43-6", "41"]:
        create_customer(client, house=house, name=f"Resident {house}")

    page = client.get("/api/customers?page=1&page_size=2")
    assert page.status_code == 200
    body = page.json()
    assert body["total"] == 5
    assert body["pages"] == 3
    assert [item["canonical_house_number"] for item in body["items"]] == ["40", "41"]

    second = client.get("/api/customers?page=2&page_size=2").json()
    assert [item["canonical_house_number"] for item in second["items"]] == ["41-1", "43-6"]


def test_search_matches_house_number_name_and_notes(client, admin):
    admin_login(client)
    create_customer(client, house="10", name="Siti Nurhaliza", notes="corner unit")
    create_customer(client, house="11", name="Ahmad", notes="rent overdue")

    by_house = client.get("/api/customers?q=10").json()
    assert [item["canonical_house_number"] for item in by_house["items"]] == ["10"]

    by_name = client.get("/api/customers?q=nurhaliza").json()
    assert [item["full_name"] for item in by_name["items"]] == ["Siti Nurhaliza"]

    by_notes = client.get("/api/customers?q=overdue").json()
    assert [item["canonical_house_number"] for item in by_notes["items"]] == ["11"]


def test_detail_and_update_including_clearing_notes(client, admin):
    admin_login(client)
    customer = create_customer(client, notes="temporary note")

    detail = client.get(f"/api/customers/{customer['id']}")
    assert detail.status_code == 200

    updated = client.patch(
        f"/api/customers/{customer['id']}",
        json={"full_name": "Ali Ahmad", "notes": None, "raw_house_number": "43 -- 06"},
    )
    assert updated.status_code == 200
    body = updated.json()
    assert body["full_name"] == "Ali Ahmad"
    assert body["notes"] is None
    assert body["canonical_house_number"] == "43-6"

    cleared = client.get(f"/api/customers/{customer['id']}").json()
    assert cleared["notes"] is None


def test_update_to_existing_house_number_is_refused(client, admin):
    admin_login(client)
    first = create_customer(client, house="20", name="First")
    create_customer(client, house="21", name="Second")
    response = client.patch(f"/api/customers/{first['id']}", json={"raw_house_number": "21"})
    assert response.status_code == 409
    unchanged = client.get(f"/api/customers/{first['id']}").json()
    assert unchanged["canonical_house_number"] == "20"


def test_delete_customer(client, admin):
    admin_login(client)
    customer = create_customer(client)
    assert client.delete(f"/api/customers/{customer['id']}").status_code == 204
    assert client.get(f"/api/customers/{customer['id']}").status_code == 404


def test_invalid_paging_is_422(client, admin):
    admin_login(client)
    assert client.get("/api/customers?page=0").status_code == 422
    assert client.get("/api/customers?page_size=1001").status_code == 422


def test_permissions_are_enforced(client, db, admin):
    admin_login(client)
    create_customer(client)
    make_user(db, username="viewonly", password="view-only-pass-1", permissions=["customers.view"])
    assert client.post("/api/auth/logout").status_code == 204
    assert login(client, "viewonly", "view-only-pass-1").status_code == 200

    assert client.get("/api/customers").status_code == 200
    create = client.post(
        "/api/customers",
        json={"raw_house_number": "99", "full_name": "Nope", "block": "1"},
    )
    assert create.status_code == 403
    assert create.json()["context"]["missing_permission"] == "customers.create"


def test_standard_user_without_customer_view_is_refused(client, db, admin):
    make_user(db, username="blind", password="blind-password-1", permissions=[])
    assert login(client, "blind", "blind-password-1").status_code == 200
    response = client.get("/api/customers")
    assert response.status_code == 403
    assert response.json()["context"]["missing_permission"] == "customers.view"


def test_list_filters_by_block_house_and_owner(client, admin):
    admin_login(client)
    for house, name, block in (
        ("10", "Ali Hassan", "A"),
        ("20", "Omar Saleh", "B"),
        ("30", "Salem Nasser", "2"),
    ):
        response = client.post(
            "/api/customers",
            json={"raw_house_number": house, "full_name": name, "block": block},
        )
        assert response.status_code == 201

    def names(**params):
        response = client.get("/api/customers", params=params)
        assert response.status_code == 200
        return [item["full_name"] for item in response.json()["items"]]

    assert names(block="A") == ["Ali Hassan"]
    assert names(house="20") == ["Omar Saleh"]
    assert names(owner="Salem") == ["Salem Nasser"]
    assert names(owner="om") == ["Omar Saleh"]
    assert names(block="B", owner="Omar") == ["Omar Saleh"]
    assert names(block="A", owner="Omar") == []


def test_table_sorts_by_block_then_house_without_cap(client, admin):
    admin_login(client)
    for house, name, block in (
        ("2", "Second", "2"),
        ("10", "Tenth", "1"),
        ("1", "First", "1"),
        ("5", "Third", "3"),
    ):
        response = client.post(
            "/api/customers",
            json={"raw_house_number": house, "full_name": name, "block": block},
        )
        assert response.status_code == 201

    body = client.get("/api/customers/table").json()
    assert body["total"] == 4
    assert "capped" not in body
    assert [(row["block"], row["canonical_house_number"]) for row in body["items"]] == [
        ("1", "1"),
        ("1", "10"),
        ("2", "2"),
        ("3", "5"),
    ]


def test_table_paginates_500_style_pages(client, admin):
    admin_login(client)
    for index in range(5):
        response = client.post(
            "/api/customers",
            json={
                "raw_house_number": str(index + 1),
                "full_name": f"Resident {index + 1}",
                "block": "A",
            },
        )
        assert response.status_code == 201

    first = client.get(
        "/api/customers/table", params={"page": 1, "page_size": 2}
    ).json()
    assert first["page"] == 1
    assert first["page_size"] == 2
    assert first["pages"] == 3
    assert first["total"] == 5
    assert [row["canonical_house_number"] for row in first["items"]] == ["1", "2"]

    second = client.get(
        "/api/customers/table", params={"page": 2, "page_size": 2}
    ).json()
    assert [row["canonical_house_number"] for row in second["items"]] == ["3", "4"]

    third = client.get(
        "/api/customers/table", params={"page": 3, "page_size": 2}
    ).json()
    assert [row["canonical_house_number"] for row in third["items"]] == ["5"]


def test_non_numeric_house_numbers_are_rejected(client, admin):
    admin_login(client)
    for house in ("A-1", "04A", "43A"):
        response = client.post(
            "/api/customers",
            json={"raw_house_number": house, "full_name": "Bad", "block": "1"},
        )
        assert response.status_code == 422, house
        assert response.json()["code"] == "validation_error"


def test_same_house_in_a_different_block_is_allowed(client, admin):
    admin_login(client)
    first = create_customer(client, house="43-6", name="First", block="1")
    second = create_customer(client, house="43-6", name="Second", block="2")
    assert first["canonical_house_number"] == second["canonical_house_number"] == "43-6"

    duplicate = client.post(
        "/api/customers",
        json={"raw_house_number": "43-6", "full_name": "Third", "block": "1"},
    )
    assert duplicate.status_code == 409


def test_list_orders_by_block_then_house(client, admin):
    admin_login(client)
    for house, name, block in (
        ("1", "Block Two", "2"),
        ("5", "Block Ten", "10"),
        ("9", "Block One Nine", "1"),
        ("2", "Block One Two", "1"),
    ):
        create_customer(client, house=house, name=name, block=block)

    items = client.get("/api/customers").json()["items"]
    assert [(item["block"], item["canonical_house_number"]) for item in items] == [
        ("1", "2"),
        ("1", "9"),
        ("2", "1"),
        ("10", "5"),
    ]


def test_phone_location_and_extra_fields_merge(client, admin):
    admin_login(client)
    created = create_customer(client, house="61", name="Ali", block="1")
    edited = client.patch(
        f"/api/customers/{created['id']}",
        json={
            "phone": "123456789",
            "location": "حي الصفا",
            "extra_fields": {"unit": "A", "code": "x"},
        },
    ).json()
    assert edited["phone"] == "123456789"
    assert edited["location"] == "حي الصفا"
    assert edited["extra_fields"] == {"unit": "A", "code": "x"}

    phone_only = client.patch(
        f"/api/customers/{created['id']}",
        json={"extra_fields": {"phone": "12345678"}},
    ).json()
    assert phone_only["phone"] == "12345678"
    assert phone_only["location"] == "حي الصفا"
    assert phone_only["extra_fields"] == {"unit": "A", "code": "x"}

    location_only = client.patch(
        f"/api/customers/{created['id']}",
        json={"extra_fields": {"location": "حي النهضة"}},
    ).json()
    assert location_only["phone"] == "12345678"
    assert location_only["location"] == "حي النهضة"
    assert location_only["extra_fields"] == {"unit": "A", "code": "x"}

    ignored_null = client.patch(
        f"/api/customers/{created['id']}",
        json={"phone": None, "extra_fields": {"unit": None, "code": "y"}},
    ).json()
    assert ignored_null["phone"] == "12345678"
    assert ignored_null["extra_fields"] == {"unit": "A", "code": "y"}

    cleared = client.patch(
        f"/api/customers/{created['id']}",
        json={"phone": "", "extra_fields": {"unit": ""}},
    ).json()
    assert cleared["phone"] == ""
    assert cleared["extra_fields"] == {"unit": "", "code": "y"}


def test_invalid_phone_is_rejected(client, admin):
    admin_login(client)
    for phone in ("0123456", "12345", "1234567890", "abc12345"):
        response = client.post(
            "/api/customers",
            json={
                "raw_house_number": "62",
                "full_name": "Bad Phone",
                "block": "1",
                "phone": phone,
            },
        )
        assert response.status_code == 422, phone
        assert response.json()["code"] == "invalid_phone"


def test_coordinates_round_trip_and_validation(client, admin):
    admin_login(client)
    created = client.post(
        "/api/customers",
        json={
            "raw_house_number": "66",
            "full_name": "Coordinate Tester",
            "block": "1",
            "latitude": 24.7136,
            "longitude": 46.6753,
        },
    )
    assert created.status_code == 201
    body = created.json()
    assert body["latitude"] == pytest.approx(24.7136)
    assert body["longitude"] == pytest.approx(46.6753)

    listed = client.get("/api/customers", params={"house": "66"}).json()["items"][0]
    assert listed["latitude"] == pytest.approx(24.7136)
    assert listed["longitude"] == pytest.approx(46.6753)

    patched = client.patch(
        f"/api/customers/{body['id']}",
        json={"latitude": 24.7, "longitude": 46.7},
    )
    assert patched.status_code == 200
    assert patched.json()["latitude"] == pytest.approx(24.7)
    assert patched.json()["longitude"] == pytest.approx(46.7)

    cleared = client.patch(
        f"/api/customers/{body['id']}",
        json={"latitude": None, "longitude": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["latitude"] is None
    assert cleared.json()["longitude"] is None

    one_only = client.patch(
        f"/api/customers/{body['id']}",
        json={"latitude": 24.7},
    )
    assert one_only.status_code == 422
    assert one_only.json()["code"] == "validation_error"

    out_of_range = client.patch(
        f"/api/customers/{body['id']}",
        json={"latitude": 91, "longitude": 46.7},
    )
    assert out_of_range.status_code == 422
    assert out_of_range.json()["code"] == "validation_error"


def test_field_search_uses_and_semantics(client, admin):
    admin_login(client)
    first = create_customer(client, house="71", name="Ali", block="1")
    second = create_customer(client, house="72", name="Omar", block="2")
    client.patch(
        f"/api/customers/{first['id']}",
        json={"phone": "123456789", "location": "حي الصفا"},
    )
    client.patch(
        f"/api/customers/{second['id']}",
        json={"phone": "987654321", "location": "حي النهضة"},
    )

    def ids(**params):
        response = client.get("/api/customers", params=params)
        assert response.status_code == 200, response.json()
        return {item["id"] for item in response.json()["items"]}

    assert ids(name="Ali") == {first["id"]}
    assert ids(house="72") == {second["id"]}
    assert ids(block="1") == {first["id"]}
    assert ids(location="النهضة") == {second["id"]}
    assert ids(phone="1234") == {first["id"]}
    assert ids(name="Ali", phone="1234") == {first["id"]}
    assert ids(name="Ali", block="1") == {first["id"]}
    assert ids(location="النهضة", block="2") == {second["id"]}
    assert ids(name="Ali", phone="987654321") == set()


def test_block_format_is_number_or_a_b(client, admin):
    admin_login(client)
    for index, block in enumerate(("1", "A", "b", "01"), start=90):
        response = client.post(
            "/api/customers",
            json={
                "raw_house_number": str(index),
                "full_name": "Block Test",
                "block": block,
            },
        )
        assert response.status_code == 201, block
        assert response.json()["block"] == block.strip().upper()

    for index, block in enumerate(("1A", "C", "1-C", "A1"), start=80):
        response = client.post(
            "/api/customers",
            json={
                "raw_house_number": str(index),
                "full_name": "Bad Block",
                "block": block,
            },
        )
        assert response.status_code == 422, block
        assert response.json()["code"] == "validation_error"


def test_blocks_endpoint_returns_sorted_distinct_values(client, admin):
    admin_login(client)
    for index, block in enumerate(("2", "A", "1", "b", "1"), start=70):
        create_customer(client, house=str(index), name="Block", block=block)
    body = client.get("/api/customers/blocks").json()
    assert body["blocks"] == ["1", "2", "A", "B"]
