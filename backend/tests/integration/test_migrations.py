from __future__ import annotations

from sqlalchemy import inspect

from tests.conftest import requires_db

pytestmark = requires_db


def test_head_schema_has_the_new_tables_and_no_probe(db_ready):
    from app.database import get_engine

    tables = set(inspect(get_engine()).get_table_names())
    expected = {
        "users",
        "sessions",
        "customers",
        "attachments",
        "import_jobs",
        "import_issues",
    }
    assert expected <= tables
    assert "system_probe" not in tables
