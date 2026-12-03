from __future__ import annotations

from tests.conftest import ADMIN_PASSWORD, login, requires_db

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def create(client, house, name, block="1", notes=None):
    payload = {"raw_house_number": house, "full_name": name, "block": block}
    if notes is not None:
        payload["notes"] = notes
    response = client.post("/api/customers", json=payload)
    assert response.status_code == 201, response.json()
    return response.json()


def search(client, query):
    response = client.get("/api/customers", params={"q": query})
    assert response.status_code == 200, response.json()
    return response.json()["items"]


def test_search_matches_arabic_name_variants_and_diacritics(client, admin):
    admin_login(client)
    created = create(client, "43 -- 6", "أحمد علي", "البلوك 4", "ملاحظة خاصة")
    create(client, "44", "مصطفى كامل", "بلوك 5")

    for query in ("أحمد", "احمد", "أَحْمَد"):
        items = search(client, query)
        assert [item["id"] for item in items] == [created["id"]], query

    for query in ("مصطفى", "مصطفي"):
        names = [item["full_name"] for item in search(client, query)]
        assert names == ["مصطفى كامل"], query


def test_search_matches_block_housing_and_note(client, admin):
    admin_login(client)
    created = create(client, "43 -- 6", "أحمد علي", "البلوك 4", "ملاحظة خاصة")

    for query in ("البلوك 4", "بلوك", "43-6", "43 -- 6", "ملاحظة", "خاصة"):
        items = search(client, query)
        assert [item["id"] for item in items] == [created["id"]], query
        assert items[0]["block"] == "البلوك 4"

    assert search(client, "اسم غير موجود") == []


def test_arabic_search_survives_eight_thousand_records(client, admin, db):
    from app.models.customer import Customer
    from app.services.house_number import house_number_sort_key

    admin_login(client)
    for start in range(0, 8000, 1000):
        db.add_all(
            [
                Customer(
                    canonical_house_number=str(number),
                    raw_house_number=str(number),
                    house_number_sort_key=house_number_sort_key(str(number)),
                    full_name=f"ساكن {number}",
                    block="البلوك 4",
                    block_sort_key="Bالبلوك 4|البلوك 4",
                    created_by=admin.id,
                )
                for number in range(start + 1, start + 1001)
            ]
        )
        db.commit()
    created = create(client, "9001", "أحمد علي", "البلوك 4", "ملاحظة")

    items = search(client, "احمد")
    assert created["id"] in [item["id"] for item in items]
    assert len(search(client, "البلوك 4")) >= 1
