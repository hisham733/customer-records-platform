from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.config import get_settings
from app.services import backup_restore


@pytest.fixture()
def backup_root(tmp_path, monkeypatch):
    monkeypatch.setenv("BACKUP_STATUS_ROOT", str(tmp_path))
    get_settings.cache_clear()
    yield tmp_path
    get_settings.cache_clear()


def write_set(
    root: Path,
    name: str = "2026-11-29_101010",
    *,
    status: str = "success",
    revision: str = "0013",
    with_dump: bool = True,
) -> Path:
    path = root / name
    path.mkdir(parents=True)
    (path / "attachments").mkdir()
    if with_dump:
        (path / "database.dump").write_bytes(b"dump")
    (path / "manifest.json").write_text(
        json.dumps(
            {
                "schema_version": 1,
                "set_name": name,
                "status": status,
                "finished_at": "2026-11-29T10:10:10Z",
                "app_version": "0.2.0",
                "db_revision": revision,
                "label": "test",
                "database": {"dump_file": "database.dump", "size_bytes": 4, "table_rows": 7},
                "attachments": {"file_count": 2, "size_bytes": 100},
                "legacy_import": {"file_count": 0, "size_bytes": 0},
            }
        ),
        encoding="utf-8",
    )
    return path


def test_list_sets_reads_manifests(backup_root):
    write_set(backup_root, "2026-11-29_101010")
    write_set(backup_root, "2026-11-28_101010", status="failed")

    sets = backup_restore.list_sets()
    assert [item["set_name"] for item in sets] == [
        "2026-11-29_101010",
        "2026-11-28_101010",
    ]
    assert sets[0]["customers"] == 7
    assert sets[0]["attachments"] == 2
    assert sets[1]["status"] == "failed"


def test_validate_rejects_incomplete_or_unknown_sets(backup_root):
    write_set(backup_root, "2026-11-29_101010")
    write_set(backup_root, "2026-11-29_101011", status="failed")
    write_set(backup_root, "2026-11-29_101012", revision="9999")
    write_set(backup_root, "2026-11-29_101013", with_dump=False)

    with pytest.raises(backup_restore.RestoreError):
        backup_restore._validate_set("2026-11-29_101011")
    with pytest.raises(backup_restore.RestoreError):
        backup_restore._validate_set("2026-11-29_101012")
    with pytest.raises(backup_restore.RestoreError):
        backup_restore._validate_set("2026-11-29_101013")
    with pytest.raises(backup_restore.RestoreError):
        backup_restore._validate_set("../etc")
    assert backup_restore._validate_set("2026-11-29_101010").name == "2026-11-29_101010"
