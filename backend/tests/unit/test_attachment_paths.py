from __future__ import annotations

import uuid

import pytest

from app.services.attachment_paths import (
    STAGING_SUFFIX,
    UnsafePath,
    build_stored_path,
    resolve_stored_path,
    safe_original_name,
    staging_path,
)


def test_build_stored_path_uses_generated_parts():
    customer_id = uuid.uuid4()
    attachment_id = uuid.uuid4()
    stored = build_stored_path(customer_id, attachment_id, ".pdf")
    assert stored == f"{customer_id}/{attachment_id}.pdf"


def test_resolve_keeps_paths_inside_root(tmp_path):
    root = tmp_path / "attachments"
    root.mkdir()
    target = root / "abc" / "file.pdf"
    target.parent.mkdir()
    target.write_bytes(b"x")
    assert resolve_stored_path(root, "abc/file.pdf") == target.resolve()


def test_traversal_is_rejected(tmp_path):
    root = tmp_path / "attachments"
    root.mkdir()
    with pytest.raises(UnsafePath):
        resolve_stored_path(root, "../outside.pdf")
    with pytest.raises(UnsafePath):
        resolve_stored_path(root, "")


def test_staging_path_appends_suffix(tmp_path):
    path = tmp_path / "file.pdf"
    assert staging_path(path).name.endswith(STAGING_SUFFIX)


def test_safe_original_name_strips_directories():
    assert safe_original_name("C:\\temp\\..\\evil.pdf") == "evil.pdf"
    assert safe_original_name(None) == ""
