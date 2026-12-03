from __future__ import annotations

from app.services.data_quality import missing_block
from tests.conftest import requires_db
from tests.helpers.data_quality_data import add_customer

pytestmark = requires_db


def test_missing_block_is_empty_when_block_is_required(db, admin):
    add_customer(db, admin, house="71", name="فارغ", block="4")
    add_customer(db, admin, house="72", name="نص فارغ", block="5")

    result = missing_block(db)
    assert result.total == 0
    assert result.items == []
