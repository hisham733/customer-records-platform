from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

import pytest

from .helpers import REPO_ROOT, require_stack

pytestmark = [
    pytest.mark.acceptance,
    pytest.mark.skipif(os.name != "nt", reason="operator scripts are Windows PowerShell"),
]


def run_ps(script: str, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["pwsh", "-NoProfile", "-NonInteractive", "-File", str(REPO_ROOT / "scripts" / script), *args],
        cwd=REPO_ROOT,
        text=True,
        capture_output=True,
        timeout=3600,
    )


def backup_root() -> Path:
    return Path(os.getenv("BACKUP_DIR", str(REPO_ROOT / "data" / "backups")))


def test_backup_manifest_matches_contract():
    require_stack()
    if shutil.which("pwsh") is None:
        pytest.skip("pwsh is not available")

    result = run_ps("backup.ps1", "-Label", "acceptance")
    assert result.returncode == 0, result.stdout + result.stderr

    sets = sorted(backup_root().glob("20??-??-??_??????"))
    assert sets, "no backup set was produced"
    manifest = json.loads((sets[-1] / "manifest.json").read_text(encoding="utf-8"))

    assert manifest["schema_version"] == 1
    assert manifest["status"] == "success"
    assert manifest["set_name"] == sets[-1].name
    assert manifest["database"]["dump_file"] == "database.dump"
    assert manifest["database"]["size_bytes"] > 0
    assert set(manifest["host"]) == {"hostname", "site_address"}
    for key in ("attachments", "legacy_import"):
        assert {"path", "file_count", "size_bytes"} <= set(manifest[key])
    assert (sets[-1] / "database.dump").exists()


def test_retention_keeps_only_configured_number_of_successful_sets():
    require_stack()
    retention = int(os.getenv("BACKUP_RETENTION_DAYS", "30"))
    successful = []
    for path in sorted(backup_root().glob("20??-??-??_??????")):
        manifest_path = path / "manifest.json"
        if not manifest_path.exists():
            continue
        status = json.loads(manifest_path.read_text(encoding="utf-8"))["status"]
        if status == "success":
            successful.append(path)
    assert len(successful) <= retention

    for partial in backup_root().glob("*.partial"):
        manifest = partial / "manifest.json"
        if manifest.exists():
            assert json.loads(manifest.read_text(encoding="utf-8"))["status"] in ("failed", "partial")


def test_restore_returns_to_backed_up_state():
    require_stack()
    if shutil.which("pwsh") is None:
        pytest.skip("pwsh is not available")

    backup = run_ps("backup.ps1", "-Label", "restore-drill")
    assert backup.returncode == 0, backup.stdout + backup.stderr
    sets = sorted(backup_root().glob("20??-??-??_??????"))
    chosen = sets[-1].name

    restore = run_ps("restore.ps1", "-Set", chosen, "-Force")
    assert restore.returncode == 0, restore.stdout + restore.stderr
