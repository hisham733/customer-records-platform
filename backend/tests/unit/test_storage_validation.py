from __future__ import annotations

from app.config import Settings
from app.services import storage


def make_settings(tmp_path, *, attachments: bool = True, legacy: bool = True) -> Settings:
    attachment_root = tmp_path / "attachments"
    legacy_root = tmp_path / "legacy-import"
    if attachments:
        attachment_root.mkdir()
    if legacy:
        legacy_root.mkdir()
    return Settings(
        attachment_root=str(attachment_root),
        legacy_import_root=str(legacy_root),
        database_url="postgresql+psycopg://unused:unused@127.0.0.1:1/unused",
    )


def test_valid_areas_pass(tmp_path):
    settings = make_settings(tmp_path)
    checks = storage.validate_storage(settings)
    assert [c.name for c in checks] == ["attach_store", "legacy_import"]
    assert all(c.ok for c in checks)


def test_missing_attachment_area_is_reported(tmp_path):
    settings = make_settings(tmp_path, attachments=False)
    check = storage.check_attachment_area(settings)
    assert check.ok is False
    assert "attachment" in (check.detail or "")


def test_missing_legacy_area_is_reported(tmp_path):
    settings = make_settings(tmp_path, legacy=False)
    check = storage.check_legacy_area(settings)
    assert check.ok is False
    assert "legacy" in (check.detail or "")


def test_validate_storage_names_failing_area(tmp_path):
    settings = make_settings(tmp_path, attachments=False, legacy=False)
    try:
        storage.validate_storage(settings)
    except storage.StorageValidationError as exc:
        joined = "; ".join(exc.issues)
        assert "attach_store" in joined
        assert "legacy_import" in joined
    else:  # pragma: no cover
        raise AssertionError("validate_storage should have raised")


def test_disk_free_bytes_returns_number(tmp_path):
    value = storage.disk_free_bytes(tmp_path)
    assert value is None or value >= 0
