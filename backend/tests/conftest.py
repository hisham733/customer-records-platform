from __future__ import annotations

import os
from datetime import UTC, datetime
from pathlib import Path

import pytest

TEST_DB = os.getenv("TEST_DATABASE_URL")
if TEST_DB:
    os.environ["DATABASE_URL"] = TEST_DB
os.environ.setdefault("COOKIE_SECURE", "false")
os.environ.setdefault("SITE_ADDRESS", "testserver")
os.environ.setdefault("INITIAL_ADMIN_USERNAME", "bootstrap-admin")
os.environ.setdefault("INITIAL_ADMIN_PASSWORD", "bootstrap-password-123")
os.environ.setdefault("SESSION_IDLE_MINUTES", "30")
os.environ.setdefault("LOCKOUT_THRESHOLD", "5")
os.environ.setdefault("LOCKOUT_MINUTES", "15")

_PROJECT_ROOT = Path(__file__).resolve().parents[2]
os.environ.setdefault("ATTACHMENT_ROOT", str(_PROJECT_ROOT / "data" / "attachments"))
os.environ.setdefault("LEGACY_IMPORT_ROOT", str(_PROJECT_ROOT / "data" / "legacy-import"))
os.environ.setdefault("IMPORT_STAGING_ROOT", str(_PROJECT_ROOT / "data" / "imports"))

requires_db = pytest.mark.skipif(
    not TEST_DB,
    reason="TEST_DATABASE_URL is not set",
)

ADMIN_PASSWORD = "admin-password-1234"


@pytest.fixture(scope="session")
def db_ready():
    if not TEST_DB:
        pytest.skip("TEST_DATABASE_URL is not set")
    from alembic.config import Config

    from alembic import command
    from app.config import get_settings
    from app.database import reset_engine

    get_settings.cache_clear()
    reset_engine()

    backend_root = Path(__file__).resolve().parents[1]
    config = Config(str(backend_root / "alembic.ini"))
    config.set_main_option("script_location", str(backend_root / "alembic"))
    command.upgrade(config, "head")
    yield


def _truncate() -> None:
    from sqlalchemy import text

    from app.database import get_session_factory

    with get_session_factory()() as session:
        session.execute(
            text(
                "TRUNCATE audit_events, app_settings, backup_settings, attachments, sessions, "
                "customers, branding, users RESTART IDENTITY CASCADE"
            )
        )
        session.commit()


@pytest.fixture()
def db(db_ready):
    _truncate()
    from app.database import get_session_factory

    with get_session_factory()() as session:
        yield session
    _truncate()


@pytest.fixture()
def client():
    from fastapi.testclient import TestClient

    from app.main import create_app

    with TestClient(create_app()) as test_client:
        yield test_client


@pytest.fixture()
def admin(db):
    from app.auth.passwords import hash_password
    from app.models.user import User

    user = User(
        username="admin",
        full_name="Office Admin",
        password_hash=hash_password(ADMIN_PASSWORD),
        role="admin",
        permissions=[],
        is_active=True,
        must_change_password=False,
        password_changed_at=datetime.now(UTC),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def make_user(
    db,
    *,
    username: str,
    password: str,
    role: str = "user",
    permissions=None,
    active=True,
    must_change=False,
):
    from app.auth.passwords import hash_password
    from app.models.user import User

    user = User(
        username=username,
        full_name=f"{username} name",
        password_hash=hash_password(password),
        role=role,
        permissions=permissions or [],
        is_active=active,
        must_change_password=must_change,
        password_changed_at=None if must_change else datetime.now(UTC),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def login(client, username: str, password: str):
    return client.post("/api/auth/login", json={"username": username, "password": password})


@pytest.fixture()
def attachment_root(tmp_path, monkeypatch):
    root = tmp_path / "attachments"
    root.mkdir()
    monkeypatch.setenv("ATTACHMENT_ROOT", str(root))
    from app.config import get_settings

    get_settings.cache_clear()
    yield root
    get_settings.cache_clear()


@pytest.fixture()
def import_staging_root(tmp_path, monkeypatch):
    root = tmp_path / "imports"
    root.mkdir()
    monkeypatch.setenv("IMPORT_STAGING_ROOT", str(root))
    from app.config import get_settings

    get_settings.cache_clear()
    yield root
    get_settings.cache_clear()


@pytest.fixture()
def legacy_root(tmp_path, monkeypatch):
    root = tmp_path / "legacy-import"
    root.mkdir()
    monkeypatch.setenv("LEGACY_IMPORT_ROOT", str(root))
    from app.config import get_settings

    get_settings.cache_clear()
    yield root
    get_settings.cache_clear()
