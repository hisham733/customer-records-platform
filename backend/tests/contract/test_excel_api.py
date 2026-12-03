from __future__ import annotations

from io import BytesIO

from openpyxl import load_workbook

from tests.conftest import ADMIN_PASSWORD, login, make_user, requires_db

pytestmark = requires_db


def admin_login(client):
    assert login(client, "admin", ADMIN_PASSWORD).status_code == 200


def test_export_returns_a_workbook(client, admin, attachment_root):
    admin_login(client)
    assert (
        client.post(
            "/api/customers",
            json={"raw_house_number": "41", "full_name": "Ali", "block": "1", "extra_fields": {"unit": "A"}},
        ).status_code
        == 201
    )

    response = client.get("/api/excel/export")
    assert response.status_code == 200
    assert response.headers["content-type"].startswith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    assert "customers-" in response.headers["content-disposition"]
    workbook = load_workbook(BytesIO(response.content), read_only=True)
    assert workbook.sheetnames == ["العملاء", "المستندات"]


def test_export_requires_permission(client, db):
    make_user(db, username="noexport", password="no-export-pass-1", permissions=["customers.view"])
    assert login(client, "noexport", "no-export-pass-1").status_code == 200
    response = client.get("/api/excel/export")
    assert response.status_code == 403
    assert response.json()["context"]["missing_permission"] == "excel.export"


def test_export_requires_a_session(client):
    assert client.get("/api/excel/export").status_code == 401
