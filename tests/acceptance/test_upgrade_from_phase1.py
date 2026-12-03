from __future__ import annotations

import os
import subprocess

import pytest

from .helpers import REPO_ROOT, require_stack

pytestmark = pytest.mark.acceptance

UPGRADE_DB = "records_upgrade_test"


def _db_user() -> str:
    return os.getenv("POSTGRES_USER", "records")


def _database_url() -> str:
    user = os.getenv("POSTGRES_USER", "records")
    password = os.getenv("POSTGRES_PASSWORD", "")
    return f"postgresql+psycopg://{user}:{password}@db:5432/{UPGRADE_DB}"


def _run(args: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["docker", "compose", *args],
        cwd=REPO_ROOT,
        text=True,
        capture_output=True,
        check=check,
        timeout=900,
    )


def _psql(sql: str) -> str:
    return _run(
        ["exec", "-T", "db", "psql", "-U", _db_user(), "-d", UPGRADE_DB, "-tAc", sql]
    ).stdout.strip()


def _alembic(revision: str) -> subprocess.CompletedProcess[str]:
    return _run(
        [
            "run",
            "--rm",
            "--no-deps",
            "-e",
            f"DATABASE_URL={_database_url()}",
            "--entrypoint",
            "alembic",
            "backend",
            "upgrade",
            revision,
        ]
    )


def test_upgrade_from_phase1_drops_the_probe_table():
    require_stack()

    _run(["exec", "-T", "db", "dropdb", "--if-exists", "-U", _db_user(), UPGRADE_DB], check=False)
    _run(["exec", "-T", "db", "createdb", "-U", _db_user(), UPGRADE_DB])

    try:
        _alembic("0001")
        _psql("INSERT INTO system_probe (label, payload) VALUES ('upgrade', '{}'::jsonb);")
        assert _psql("SELECT count(*) FROM system_probe;") == "1"

        _alembic("head")
        assert _psql("SELECT to_regclass('public.system_probe') IS NULL;") == "t"
        assert _psql("SELECT to_regclass('public.users') IS NOT NULL;") == "t"
        assert _psql("SELECT to_regclass('public.customers') IS NOT NULL;") == "t"
    finally:
        _run(["exec", "-T", "db", "dropdb", "--if-exists", "-U", _db_user(), UPGRADE_DB], check=False)
