from __future__ import annotations

import json
import os
import re
import shutil
import socket
import subprocess
import threading
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import text
from sqlalchemy.engine import make_url

from ..config import get_settings
from ..database import get_session_factory, reset_engine
from . import audit

SET_NAME_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}_\d{6}$")
MAX_MESSAGE = 500


class RestoreError(RuntimeError):
    pass


_lock = threading.Lock()
_running = False
_state: dict[str, Any] = {
    "status": "idle",
    "set_name": None,
    "safety_set": None,
    "step": None,
    "message": None,
    "actor": None,
    "started_at": None,
    "finished_at": None,
}


def _now() -> str:
    return datetime.now(UTC).isoformat()


def state_snapshot() -> dict[str, Any]:
    with _lock:
        return dict(_state)


def is_restoring() -> bool:
    with _lock:
        return _state["status"] == "running"


def _set_step(step: str, message: str | None = None) -> None:
    with _lock:
        _state["step"] = step
        _state["message"] = message


def _finish(status: str, message: str | None = None) -> None:
    global _running
    with _lock:
        _state["status"] = status
        _state["message"] = message
        _state["finished_at"] = _now()
        _running = False


def _root() -> Path:
    return Path(get_settings().backup_status_root)


def _read_manifest(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads((path / "manifest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return None
    return data if isinstance(data, dict) else None


def list_sets() -> list[dict[str, Any]]:
    root = _root()
    if not root.is_dir():
        return []
    sets: list[dict[str, Any]] = []
    for entry in root.iterdir():
        if not entry.is_dir() or not SET_NAME_PATTERN.fullmatch(entry.name):
            continue
        manifest = _read_manifest(entry)
        if manifest is None:
            continue
        database = manifest.get("database") or {}
        attachments = manifest.get("attachments") or {}
        legacy = manifest.get("legacy_import") or {}
        sets.append(
            {
                "set_name": entry.name,
                "status": str(manifest.get("status") or "unknown"),
                "label": manifest.get("label")
                if isinstance(manifest.get("label"), str)
                else None,
                "finished_at": manifest.get("finished_at")
                if isinstance(manifest.get("finished_at"), str)
                else None,
                "app_version": manifest.get("app_version")
                if isinstance(manifest.get("app_version"), str)
                else None,
                "db_revision": manifest.get("db_revision")
                if isinstance(manifest.get("db_revision"), str)
                else None,
                "customers": int(database.get("table_rows") or 0),
                "attachments": int(attachments.get("file_count") or 0),
                "legacy_files": int(legacy.get("file_count") or 0),
                "size_bytes": int(database.get("size_bytes") or 0)
                + int(attachments.get("size_bytes") or 0)
                + int(legacy.get("size_bytes") or 0),
            }
        )
    sets.sort(key=lambda item: item["set_name"], reverse=True)
    return sets


def _set_path(set_name: str) -> Path:
    if not isinstance(set_name, str) or not SET_NAME_PATTERN.fullmatch(set_name):
        raise RestoreError("اسم النسخة الاحتياطية غير صالح.")
    root = _root().resolve()
    path = (root / set_name).resolve()
    if path.parent != root:
        raise RestoreError("مسار النسخة الاحتياطية غير صالح.")
    return path


def _known_revisions() -> set[str]:
    versions = Path(__file__).resolve().parents[2] / "alembic" / "versions"
    revisions: set[str] = set()
    try:
        files = versions.glob("*.py")
    except OSError:
        return revisions
    for file in files:
        try:
            content = file.read_text(encoding="utf-8")
        except OSError:
            continue
        match = re.search(r'^revision:\s*str\s*=\s*"([^"]+)"', content, re.MULTILINE)
        if match:
            revisions.add(match.group(1))
    return revisions


def _validate_set(set_name: str) -> Path:
    path = _set_path(set_name)
    if not path.is_dir():
        raise RestoreError("النسخة الاحتياطية غير موجودة.")
    manifest = _read_manifest(path)
    if manifest is None:
        raise RestoreError("ملف البيان (manifest) مفقود أو غير صالح.")
    if manifest.get("status") != "success":
        raise RestoreError("هذه النسخة غير مكتملة ولا يمكن استعادتها.")
    dump = path / "database.dump"
    if not dump.is_file() or dump.stat().st_size <= 0:
        raise RestoreError("ملف قاعدة البيانات في النسخة مفقود أو فارغ.")
    attachments = path / "attachments"
    if not attachments.is_dir():
        raise RestoreError("مجلد المستندات في النسخة مفقود.")
    revision = manifest.get("db_revision")
    if not isinstance(revision, str) or revision not in _known_revisions():
        raise RestoreError("نسخة قاعدة البيانات غير معروفة لهذا الإصدار من النظام.")
    return path


def _pg_env() -> dict[str, str]:
    settings = get_settings()
    url = make_url(settings.database_url)
    env = dict(os.environ)
    env.update(
        {
            "PGHOST": url.host or "db",
            "PGPORT": str(url.port or 5432),
            "PGUSER": url.username or "records",
            "PGPASSWORD": url.password or "",
            "PGDATABASE": url.database or "records",
        }
    )
    return env


def _run_pg(command: list[str], timeout: int) -> None:
    result = subprocess.run(
        command,
        env=_pg_env(),
        capture_output=True,
        text=True,
        timeout=timeout,
    )
    if result.returncode != 0:
        detail = (result.stderr or result.stdout or "").strip()[-MAX_MESSAGE:]
        raise RestoreError(f"{command[0]} فشل: {detail or 'خطأ غير معروف'}")


def _count_tree(path: Path) -> tuple[int, int]:
    if not path.exists():
        return 0, 0
    count = 0
    size = 0
    for item in path.rglob("*"):
        if item.is_file():
            count += 1
            try:
                size += item.stat().st_size
            except OSError:
                pass
    return count, size


def _current_revision() -> str:
    with get_session_factory()() as db:
        value = db.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
    return str(value)


def _create_safety_backup() -> str:
    settings = get_settings()
    root = _root()
    root.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC)
    for _ in range(5):
        set_name = stamp.strftime("%Y-%m-%d_%H%M%S")
        final = root / set_name
        partial = root / f"{set_name}.partial"
        if not final.exists() and not partial.exists():
            break
        stamp += timedelta(seconds=1)
    else:
        raise RestoreError("تعذر إنشاء اسم لنسخة الأمان.")

    attachments_source = Path(settings.attachment_root)
    legacy_source = Path(settings.legacy_import_root)
    started = datetime.now(UTC)
    try:
        partial.mkdir(parents=True)
        dump = partial / "database.dump"
        _run_pg(["pg_dump", "-Fc", "-f", str(dump)], timeout=900)
        shutil.copytree(attachments_source, partial / "attachments", dirs_exist_ok=True)
        shutil.copytree(legacy_source, partial / "legacy-import", dirs_exist_ok=True)
        with get_session_factory()() as db:
            rows = int(db.execute(text("SELECT count(*) FROM customers")).scalar_one())
        attachment_count, attachment_size = _count_tree(attachments_source)
        legacy_count, legacy_size = _count_tree(legacy_source)
        finished = datetime.now(UTC)
        manifest = {
            "schema_version": 1,
            "set_name": set_name,
            "status": "success",
            "started_at": started.isoformat(),
            "finished_at": finished.isoformat(),
            "app_version": settings.app_version,
            "db_revision": _current_revision(),
            "label": "pre-restore safety",
            "error": "",
            "host": {
                "hostname": socket.gethostname(),
                "site_address": settings.site_address,
            },
            "database": {
                "dump_file": "database.dump",
                "size_bytes": dump.stat().st_size,
                "table_rows": rows,
            },
            "attachments": {
                "path": str(attachments_source),
                "file_count": attachment_count,
                "size_bytes": attachment_size,
            },
            "legacy_import": {
                "path": str(legacy_source),
                "file_count": legacy_count,
                "size_bytes": legacy_size,
            },
            "duration_seconds": int((finished - started).total_seconds()),
        }
        partial.joinpath("manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        partial.rename(final)
        return set_name
    except Exception:
        shutil.rmtree(partial, ignore_errors=True)
        raise


def _replace_directory(source: Path, target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    for child in list(target.iterdir()):
        if child.is_dir():
            shutil.rmtree(child)
        else:
            child.unlink()
    for child in source.iterdir():
        if child.is_dir():
            shutil.copytree(child, target / child.name)
        else:
            shutil.copy2(child, target / child.name)


def _upgrade_database() -> None:
    from alembic.config import Config

    from alembic import command

    root = Path(__file__).resolve().parents[2]
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "alembic"))
    command.upgrade(config, "head")


def _record_audit(set_name: str, safety_set: str, actor: str) -> None:
    try:
        with get_session_factory()() as db:
            audit.record(
                db,
                actor=None,
                action="backup.restored",
                entity_type="backup",
                entity_id=set_name,
                metadata={
                    "set_name": set_name,
                    "safety_set": safety_set,
                    "restored_by": actor,
                },
            )
            db.commit()
    except Exception:
        pass


def _worker(set_name: str, actor: str) -> None:
    settings = get_settings()
    safety_set = ""
    try:
        time.sleep(1.0)
        _set_step("safety", "إنشاء نسخة أمان قبل الاستعادة...")
        safety_set = _create_safety_backup()
        with _lock:
            _state["safety_set"] = safety_set

        path = _set_path(set_name)
        _set_step("database", "استعادة قاعدة البيانات...")
        time.sleep(0.5)
        reset_engine()
        sql_path = Path("/tmp/records-restore.sql")
        try:
            generated = subprocess.run(
                [
                    "pg_restore",
                    "--clean",
                    "--if-exists",
                    "--no-owner",
                    "--no-privileges",
                    "-f",
                    "-",
                    str(path / "database.dump"),
                ],
                env=_pg_env(),
                capture_output=True,
                text=True,
                timeout=600,
            )
            if generated.returncode != 0:
                detail = (generated.stderr or "").strip()[-MAX_MESSAGE:]
                raise RestoreError(
                    f"pg_restore فشل: {detail or 'خطأ غير معروف'}"
                )
            sql = "\n".join(
                line
                for line in generated.stdout.splitlines()
                if not line.strip().startswith("SET transaction_timeout")
            )
            sql_path.write_text(sql, encoding="utf-8")
            _run_pg(
                ["psql", "-v", "ON_ERROR_STOP=1", "-1", "-f", str(sql_path)],
                timeout=1800,
            )
        finally:
            sql_path.unlink(missing_ok=True)
        reset_engine()

        _set_step("files", "استعادة المستندات...")
        _replace_directory(path / "attachments", Path(settings.attachment_root))
        legacy_source = path / "legacy-import"
        if legacy_source.is_dir():
            _replace_directory(legacy_source, Path(settings.legacy_import_root))

        _set_step("migrate", "تحديث مخطط قاعدة البيانات...")
        _upgrade_database()
        reset_engine()

        _set_step("audit", "تسجيل العملية...")
        _record_audit(set_name, safety_set, actor)

        _finish(
            "success",
            f"تمت استعادة النسخة {set_name}. نسخة الأمان: {safety_set}.",
        )
    except Exception as exc:
        reset_engine()
        _finish("failed", str(exc)[:MAX_MESSAGE] or "فشلت الاستعادة.")


def start_restore(set_name: str, actor: str) -> dict[str, Any]:
    global _running
    _validate_set(set_name)
    with _lock:
        if _running:
            raise RestoreError("هناك عملية استعادة قيد التشغيل بالفعل.")
        _running = True
        _state.update(
            {
                "status": "running",
                "set_name": set_name,
                "safety_set": None,
                "step": "queued",
                "message": "في الانتظار...",
                "actor": actor,
                "started_at": _now(),
                "finished_at": None,
            }
        )
    thread = threading.Thread(
        target=_worker, args=(set_name, actor), name="backup-restore", daemon=True
    )
    try:
        thread.start()
    except Exception:
        _finish("failed", "تعذر بدء عملية الاستعادة.")
        raise
    return state_snapshot()
