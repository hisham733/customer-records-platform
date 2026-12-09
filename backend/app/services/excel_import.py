from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import func, select, tuple_
from sqlalchemy.exc import IntegrityError

from ..config import Settings, get_settings
from ..database import get_session_factory
from ..excel.headers import value_at
from ..excel.import_workbook import WorkbookImportError, inspect_workbook, iter_rows
from ..excel.legacy_ingestion import ingest_legacy_file
from ..excel.path_mapping import is_system_link, resolve_legacy_path
from ..models.attachment import Attachment
from ..models.customer import Customer
from ..models.import_issue import ImportIssue
from ..models.import_job import ImportJob
from ..models.user import User
from ..services import app_settings as app_settings_service
from ..services import audit
from ..services.arabic import build_customer_search_text
from ..services.attachment_paths import UnsafePath, resolve_stored_path
from ..services.attachment_storage import unlink_file
from ..services.attachments import store_imported_file  # noqa: F401  (reuse via legacy module)
from ..services.blocks import InvalidBlock, block_key, clean_block
from ..services.blocks import block_sort_key as make_block_sort_key
from ..services.house_number import (
    InvalidHouseNumber,
    house_number_sort_key,
    validate_house_number,
)
from ..services.names import UNKNOWN_CUSTOMER_NAME
from ..services.phone import InvalidPhone as PhoneValueError
from ..services.phone import normalize_phone
from .customers import record_owner_history

logger = logging.getLogger("records.excel_import")
COMMIT_CHUNK_SIZE = 250


@dataclass
class ImportCounters:
    processed_rows: int = 0
    created_count: int = 0
    updated_count: int = 0
    files_ingested_count: int = 0
    issues_count: int = 0


def _persist_counters(job: ImportJob, counters: ImportCounters) -> None:
    job.processed_rows = counters.processed_rows
    job.created_count = counters.created_count
    job.updated_count = counters.updated_count
    job.files_ingested_count = counters.files_ingested_count
    job.issues_count = counters.issues_count


def _add_issue(
    db,
    job: ImportJob,
    counters: ImportCounters,
    row_number: int,
    house_number: str | None,
    issue_type: str,
    value: str | None,
    message: str,
    *,
    issue_code: str | None = None,
    block: str | None = None,
) -> None:
    db.add(
        ImportIssue(
            job_id=job.id,
            row_number=row_number,
            house_number=house_number,
            block=block,
            issue_type=issue_type,
            issue_code=issue_code or issue_type,
            value=value,
            message=message,
        )
    )
    counters.issues_count += 1


def _row_lookup_key(header_map, values) -> tuple[str, str] | None:
    """Return the customer key for a row without adding issues or mutating state."""
    raw_value = value_at(values, header_map.raw_index)
    canonical_value = value_at(values, header_map.canonical_index)
    house_input = raw_value or canonical_value
    if not house_input:
        return None

    try:
        canonical = validate_house_number(house_input)
    except InvalidHouseNumber:
        return None

    block_value = (
        value_at(values, header_map.block_index)
        if header_map.block_index is not None
        else ""
    )
    try:
        cleaned_block = clean_block(block_value)
    except InvalidBlock:
        return None

    return (block_key(cleaned_block), canonical)


def _find_customer(db, canonical: str, cleaned_block: str) -> Customer | None:
    return db.execute(
        select(Customer).where(
            Customer.canonical_house_number == canonical,
            func.lower(func.btrim(Customer.block)) == block_key(cleaned_block),
        )
    ).scalar_one_or_none()


def _load_customers_for_keys(db, keys: set[tuple[str, str]]) -> dict[tuple[str, str], Customer]:
    if not keys:
        return {}
    customers = db.scalars(
        select(Customer).where(
            tuple_(
                func.lower(func.btrim(Customer.block)),
                Customer.canonical_house_number,
            ).in_(sorted(keys))
        )
    ).all()
    return {
        (block_key(customer.block), customer.canonical_house_number): customer
        for customer in customers
    }


def _is_customer_key_conflict(exc: IntegrityError) -> bool:
    original = getattr(exc, "orig", None)
    diag = getattr(original, "diag", None)
    return getattr(diag, "constraint_name", None) == "ux_customers_block_canonical"


def _apply_row(
    db,
    job: ImportJob,
    counters: ImportCounters,
    row_number: int,
    header_map,
    values,
    settings: Settings,
    seen_keys: set[tuple[str, str]],
    seen_files: set[str],
    policy=None,
    first_import: bool = False,
    created_files: list[str] | None = None,
    customer_map: dict[tuple[str, str], Customer] | None = None,
    lookup_key: tuple[str, str] | None = None,
) -> None:
    raw_value = value_at(values, header_map.raw_index)
    canonical_value = value_at(values, header_map.canonical_index)
    house_input = raw_value or canonical_value
    block_value = (
        value_at(values, header_map.block_index)
        if header_map.block_index is not None
        else ""
    )

    if not house_input:
        _add_issue(
            db,
            job,
            counters,
            row_number,
            None,
            "invalid_row",
            None,
            "A house number is required.",
            issue_code="missing_house",
            block=block_value or None,
        )
        return

    try:
        canonical = validate_house_number(house_input)
    except InvalidHouseNumber as exc:
        _add_issue(
            db,
            job,
            counters,
            row_number,
            house_input,
            "invalid_row",
            house_input,
            str(exc),
            issue_code="invalid_house",
            block=block_value or None,
        )
        return

    try:
        cleaned_block = clean_block(block_value)
    except InvalidBlock as exc:
        _add_issue(
            db,
            job,
            counters,
            row_number,
            house_input,
            "invalid_row",
            block_value,
            str(exc),
            issue_code="missing_block" if not str(block_value).strip() else "invalid_block",
            block=block_value or None,
        )
        return

    phone_value = (
        value_at(values, header_map.phone_index)
        if header_map.phone_index is not None
        else ""
    )
    location_value = (
        value_at(values, header_map.location_index)
        if header_map.location_index is not None
        else ""
    )
    try:
        cleaned_phone = normalize_phone(phone_value)
    except PhoneValueError as exc:
        _add_issue(
            db,
            job,
            counters,
            row_number,
            house_input,
            "invalid_row",
            phone_value,
            str(exc),
            issue_code="invalid_phone",
            block=cleaned_block,
        )
        return
    cleaned_location = str(location_value or "").strip()
    if len(cleaned_location) > 255:
        _add_issue(
            db,
            job,
            counters,
            row_number,
            house_input,
            "invalid_row",
            location_value,
            "location must be at most 255 characters",
            issue_code="location_too_long",
            block=cleaned_block,
        )
        return

    house_key = lookup_key or (block_key(cleaned_block), canonical)
    if house_key in seen_keys:
        _add_issue(
            db,
            job,
            counters,
            row_number,
            house_input,
            "duplicate_row",
            house_input,
            "This house number already appeared earlier in the workbook for this block.",
            issue_code="duplicate_house_in_file",
            block=cleaned_block,
        )
        return

    name = value_at(values, header_map.name_index)
    notes = value_at(values, header_map.notes_index)
    extras = {
        header: value_at(values, index)
        for index, header in header_map.extras
        if value_at(values, index)
    }

    if customer_map is not None:
        customer = customer_map.get(house_key)
    else:
        customer = _find_customer(db, canonical, cleaned_block)

    created = False
    if customer is None:
        if not name:
            if not first_import:
                _add_issue(
                    db,
                    job,
                    counters,
                    row_number,
                    house_input,
                    "invalid_row",
                    house_input,
                    "A name is required for a new customer.",
                    issue_code="missing_name",
                    block=cleaned_block,
                )
                return
            name = UNKNOWN_CUSTOMER_NAME
        customer = Customer(
            canonical_house_number=canonical,
            raw_house_number=canonical,
            house_number_sort_key=house_number_sort_key(canonical),
            full_name=name,
            block=cleaned_block,
            block_sort_key=make_block_sort_key(cleaned_block),
            phone=cleaned_phone,
            location=cleaned_location,
            notes=notes or None,
            extra_fields=extras,
            search_text=build_customer_search_text(
                full_name=name,
                block=cleaned_block,
                canonical_house_number=canonical,
                raw_house_number=canonical,
                notes=notes or None,
                location=cleaned_location,
                phone=cleaned_phone,
            ),
            created_by=job.created_by,
        )
        db.add(customer)
        db.flush()
        record_owner_history(
            db,
            customer,
            owner_name=name,
            previous_name=None,
            action="initial",
            changed_by=job.created_by,
        )
        counters.created_count += 1
        created = True

    if not created:
        if raw_value:
            customer.raw_house_number = canonical
        if name and name != customer.full_name:
            previous_owner = customer.full_name
            customer.full_name = name
            record_owner_history(
                db,
                customer,
                owner_name=name,
                previous_name=previous_owner,
                action="changed",
                changed_by=job.created_by,
            )
        if header_map.block_index is not None:
            customer.block = cleaned_block
            customer.block_sort_key = make_block_sort_key(cleaned_block)
        if phone_value:
            customer.phone = cleaned_phone
        if location_value:
            customer.location = cleaned_location
        if notes:
            customer.notes = notes
        if extras:
            merged = dict(customer.extra_fields or {})
            merged.update(extras)
            customer.extra_fields = merged
        customer.search_text = build_customer_search_text(
            full_name=customer.full_name,
            block=customer.block,
            canonical_house_number=customer.canonical_house_number,
            raw_house_number=customer.raw_house_number,
            notes=customer.notes,
            location=customer.location,
            phone=customer.phone,
        )
        customer.updated_at = datetime.now(UTC)
        counters.updated_count += 1
        db.flush()

    new_files: set[str] = set()
    for index, header in header_map.legacy:
        value = value_at(values, index)
        if not value:
            continue
        if is_system_link(value, settings):
            continue
        resolution = resolve_legacy_path(value, settings)
        if resolution.issue_type is not None:
            _add_issue(
                db,
                job,
                counters,
                row_number,
                house_input,
                resolution.issue_type,
                value,
                resolution.message or "The reference could not be used.",
                issue_code=resolution.issue_type,
                block=cleaned_block,
            )
            continue
        assert resolution.path is not None
        file_key = str(resolution.path).lower()
        if file_key in seen_files or file_key in new_files:
            _add_issue(
                db,
                job,
                counters,
                row_number,
                house_input,
                "duplicate_file",
                value,
                "This file was already copied earlier in the import.",
                issue_code="duplicate_file",
                block=cleaned_block,
            )
            continue
        attachment, issue = ingest_legacy_file(
            db,
            customer=customer,
            source_path=resolution.path,
            header=header,
            uploader_id=job.created_by,
            settings=settings,
            policy=policy,
        )
        if issue is not None:
            code, message = issue
            _add_issue(
                db,
                job,
                counters,
                row_number,
                house_input,
                code,
                value,
                message,
                issue_code=code,
                block=cleaned_block,
            )
            continue
        if attachment is not None:
            if created_files is not None:
                created_files.append(attachment.stored_path)
            new_files.add(file_key)
            counters.files_ingested_count += 1

    # Commit in-memory duplicate state only after the row has completed
    # successfully. The caller restores counters if the savepoint rolls back.
    seen_keys.add(house_key)
    seen_files.update(new_files)
    if customer_map is not None:
        customer_map[house_key] = customer


def _audit_import(db, job: ImportJob, action: str) -> None:
    user = db.get(User, job.created_by) if job.created_by is not None else None
    audit.record(
        db,
        actor=user,
        action=action,
        entity_type="import_job",
        entity_id=str(job.id),
        metadata={
            "filename": job.filename,
            "total_rows": job.total_rows,
            "created_count": job.created_count,
            "updated_count": job.updated_count,
            "files_ingested_count": job.files_ingested_count,
            "issues_count": job.issues_count,
        },
    )


def _cleanup_uncommitted_files(
    db,
    stored_paths: list[str],
    settings: Settings,
    *,
    reason: str,
) -> None:
    for stored_path in sorted(set(path for path in stored_paths if path)):
        try:
            referenced = db.scalar(
                select(Attachment.id)
                .where(Attachment.stored_path == stored_path)
                .limit(1)
            )
        except Exception:
            logger.exception(
                "could not check attachment reference before cleanup",
                extra={"event": "attachment_cleanup_reference_failed", "path": stored_path},
            )
            continue
        if referenced is not None:
            continue
        try:
            path = resolve_stored_path(settings.attachment_root, stored_path)
        except (UnsafePath, OSError, ValueError):
            logger.exception(
                "could not resolve attachment path for cleanup",
                extra={
                    "event": "attachment_cleanup_path_failed",
                    "path": stored_path,
                    "reason": reason,
                },
            )
            continue
        try:
            unlink_file(path)
        except Exception:
            logger.exception(
                "attachment cleanup failed",
                extra={
                    "event": "attachment_cleanup_failed",
                    "path": stored_path,
                    "reason": reason,
                },
            )


def _fail(
    db,
    job_id,
    message: str,
    *,
    pending_files: list[str] | None = None,
    settings: Settings | None = None,
) -> None:
    db.rollback()
    if pending_files and settings is not None:
        _cleanup_uncommitted_files(db, pending_files, settings, reason="chunk")
    job = db.get(ImportJob, job_id)
    if job is None:
        return
    job.status = "failed"
    job.error_message = message[:500]
    job.finished_at = datetime.now(UTC)
    db.flush()
    _audit_import(db, job, "import.failed")
    db.commit()


def _iter_row_batches(path):
    """Yield chunks of at most COMMIT_CHUNK_SIZE rows.

    If reading the workbook fails after some rows have been read, yield that
    partial batch first so those rows are processed, then re-raise. The caller
    does not commit a partial batch after a failure.
    """
    batch = []
    try:
        for row in iter_rows(path):
            batch.append(row)
            if len(batch) >= COMMIT_CHUNK_SIZE:
                yield batch
                batch = []
    except Exception:
        if batch:
            yield batch
        raise
    else:
        if batch:
            yield batch


def _attempt_row(
    db,
    job: ImportJob,
    counters: ImportCounters,
    row_number,
    header_map,
    values,
    settings: Settings,
    seen_keys: set[tuple[str, str]],
    seen_files: set[str],
    policy,
    first_import: bool,
    row_created_files: list[str],
    customer_map: dict[tuple[str, str], Customer],
    lookup_key: tuple[str, str] | None,
) -> None:
    with db.begin_nested():
        _apply_row(
            db,
            job,
            counters,
            row_number,
            header_map,
            values,
            settings,
            seen_keys,
            seen_files,
            policy,
            first_import=first_import,
            created_files=row_created_files,
            customer_map=customer_map,
            lookup_key=lookup_key,
        )


def _record_row_failure(
    db,
    job: ImportJob,
    counters: ImportCounters,
    row_number,
    lookup_key: tuple[str, str] | None,
    customer_map: dict[tuple[str, str], Customer],
    row_created_files: list[str],
    settings: Settings,
    created_before: int,
    updated_before: int,
    files_before: int,
    issues_before: int,
) -> None:
    logger.exception("import row failed", extra={"event": "import_row_failed"})
    if lookup_key is not None:
        customer_map.pop(lookup_key, None)
    _cleanup_uncommitted_files(db, row_created_files, settings, reason="row")
    counters.created_count = created_before
    counters.updated_count = updated_before
    counters.files_ingested_count = files_before
    counters.issues_count = issues_before
    _add_issue(
        db,
        job,
        counters,
        row_number,
        None,
        "invalid_row",
        None,
        "The row could not be processed.",
        issue_code="unexpected_row_error",
    )


def _process_batch(
    db,
    job: ImportJob,
    counters: ImportCounters,
    batch,
    settings: Settings,
    seen_keys: set[tuple[str, str]],
    seen_files: set[str],
    pending_chunk_files: list[str],
    policy,
    first_import: bool,
) -> None:
    prepared = []
    keys: set[tuple[str, str]] = set()
    for row_number, header_map, values in batch:
        lookup_key = _row_lookup_key(header_map, values)
        prepared.append((row_number, header_map, values, lookup_key))
        if lookup_key is not None:
            keys.add(lookup_key)

    # The map is a per-chunk snapshot. Concurrent updates to an existing
    # customer are not re-read, so this import's field updates win for the
    # chunk. Missing keys are handled by the insert-conflict recovery path.
    customer_map = {} if first_import else _load_customers_for_keys(db, keys)

    for row_number, header_map, values, lookup_key in prepared:
        created_before = counters.created_count
        updated_before = counters.updated_count
        files_before = counters.files_ingested_count
        issues_before = counters.issues_count
        row_created_files: list[str] = []

        try:
            _attempt_row(
                db,
                job,
                counters,
                row_number,
                header_map,
                values,
                settings,
                seen_keys,
                seen_files,
                policy,
                first_import,
                row_created_files,
                customer_map,
                lookup_key,
            )
        except IntegrityError as exc:
            if lookup_key is None or not _is_customer_key_conflict(exc):
                _record_row_failure(
                    db,
                    job,
                    counters,
                    row_number,
                    lookup_key,
                    customer_map,
                    row_created_files,
                    settings,
                    created_before,
                    updated_before,
                    files_before,
                    issues_before,
                )
            else:
                recovered = _find_customer(db, lookup_key[1], lookup_key[0])
                if recovered is None:
                    _record_row_failure(
                        db,
                        job,
                        counters,
                        row_number,
                        lookup_key,
                        customer_map,
                        row_created_files,
                        settings,
                        created_before,
                        updated_before,
                        files_before,
                        issues_before,
                    )
                else:
                    if row_created_files:
                        _cleanup_uncommitted_files(
                            db, row_created_files, settings, reason="row"
                        )
                        row_created_files.clear()
                    counters.created_count = created_before
                    counters.updated_count = updated_before
                    counters.files_ingested_count = files_before
                    counters.issues_count = issues_before
                    customer_map[lookup_key] = recovered
                    try:
                        _attempt_row(
                            db,
                            job,
                            counters,
                            row_number,
                            header_map,
                            values,
                            settings,
                            seen_keys,
                            seen_files,
                            policy,
                            first_import,
                            row_created_files,
                            customer_map,
                            lookup_key,
                        )
                    except Exception:
                        _record_row_failure(
                            db,
                            job,
                            counters,
                            row_number,
                            lookup_key,
                            customer_map,
                            row_created_files,
                            settings,
                            created_before,
                            updated_before,
                            files_before,
                            issues_before,
                        )
                    else:
                        pending_chunk_files.extend(row_created_files)
        except Exception:
            _record_row_failure(
                db,
                job,
                counters,
                row_number,
                lookup_key,
                customer_map,
                row_created_files,
                settings,
                created_before,
                updated_before,
                files_before,
                issues_before,
            )
        else:
            pending_chunk_files.extend(row_created_files)
        counters.processed_rows += 1


def process_job(job_id) -> None:
    session_factory = get_session_factory()
    with session_factory() as db:
        job = db.get(ImportJob, job_id)
        if job is None:
            return
        job.status = "running"
        job.started_at = datetime.now(UTC)
        db.commit()

        settings = get_settings()
        policy = app_settings_service.get_policy(db)
        path = Path(settings.import_staging_root) / job.stored_path
        seen_keys: set[tuple[str, str]] = set()
        seen_files: set[str] = set()
        pending_chunk_files: list[str] = []
        counters = ImportCounters(
            processed_rows=job.processed_rows,
            created_count=job.created_count,
            updated_count=job.updated_count,
            files_ingested_count=job.files_ingested_count,
            issues_count=job.issues_count,
        )

        try:
            inspection = inspect_workbook(path, settings.max_import_rows)
            job.total_rows = inspection.data_rows
            db.commit()

            first_import = (
                db.scalar(select(func.count()).select_from(Customer)) or 0
            ) == 0

            committed_since_chunk = 0
            for batch in _iter_row_batches(path):
                _process_batch(
                    db,
                    job,
                    counters,
                    batch,
                    settings,
                    seen_keys,
                    seen_files,
                    pending_chunk_files,
                    policy,
                    first_import,
                )
                committed_since_chunk += len(batch)
                if committed_since_chunk >= COMMIT_CHUNK_SIZE:
                    _persist_counters(job, counters)
                    db.commit()
                    pending_chunk_files.clear()
                    committed_since_chunk = 0

            if committed_since_chunk:
                _persist_counters(job, counters)
                db.commit()
                pending_chunk_files.clear()

            _persist_counters(job, counters)
            job.status = "completed"
            job.finished_at = datetime.now(UTC)
            db.flush()
            _audit_import(db, job, "import.completed")
            db.commit()
        except WorkbookImportError as exc:
            _fail(
                db,
                job_id,
                exc.detail,
                pending_files=pending_chunk_files,
                settings=settings,
            )
        except Exception:
            logger.exception("import job failed", extra={"event": "import_job_failed"})
            _fail(
                db,
                job_id,
                "The import failed while processing the workbook.",
                pending_files=pending_chunk_files,
                settings=settings,
            )


def run_import_job(job_id) -> None:
    process_job(job_id)
