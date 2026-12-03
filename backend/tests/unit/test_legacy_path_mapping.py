from __future__ import annotations

from app.config import Settings
from app.excel.path_mapping import is_system_link, resolve_legacy_path


def make_settings(tmp_path, mapping=None) -> Settings:
    return Settings(
        legacy_import_root=str(tmp_path / "legacy"),
        legacy_path_map=mapping or {"C:\\LegacyDocs\\": "", "D:\\Old\\": "archive"},
        site_address="records.office.lan",
        database_url="postgresql+psycopg://unused:unused@127.0.0.1:1/unused",
    )


def test_maps_windows_path(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("C:\\LegacyDocs\\2024\\receipt.pdf", settings)
    assert result.issue_type is None
    assert result.path == (tmp_path / "legacy" / "2024" / "receipt.pdf").resolve()


def test_maps_second_prefix_to_subfolder(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("d:\\old\\contract.pdf", settings)
    assert result.issue_type is None
    assert result.path == (tmp_path / "legacy" / "archive" / "contract.pdf").resolve()


def test_file_uri_is_decoded(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("file:///C:/LegacyDocs/rent%20receipt.pdf", settings)
    assert result.issue_type is None
    assert result.path is not None
    assert result.path.name == "rent receipt.pdf"


def test_relative_path_resolves_under_legacy_root(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("2024/contract.pdf", settings)
    assert result.path == (tmp_path / "legacy" / "2024" / "contract.pdf").resolve()


def test_unmapped_absolute_path_is_reported(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("C:\\Other\\file.pdf", settings)
    assert result.issue_type == "unmapped_path"
    assert result.path is None


def test_traversal_is_rejected(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("C:\\LegacyDocs\\..\\secret.pdf", settings)
    assert result.issue_type == "unsafe_path"
    assert result.path is None


def test_encoded_traversal_is_rejected(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("file:///C:/LegacyDocs/%2e%2e/secret.pdf", settings)
    assert result.issue_type == "unsafe_path"


def test_relative_escape_is_rejected(tmp_path):
    settings = make_settings(tmp_path)
    result = resolve_legacy_path("../outside.pdf", settings)
    assert result.issue_type == "unsafe_path"


def test_system_links_are_recognised(tmp_path):
    settings = make_settings(tmp_path)
    assert is_system_link("/f/abc", settings)
    assert is_system_link("https://records.office.lan/f/abc", settings)
    assert not is_system_link("https://evil.example/f/abc", settings)
    assert not is_system_link("C:\\LegacyDocs\\a.pdf", settings)
