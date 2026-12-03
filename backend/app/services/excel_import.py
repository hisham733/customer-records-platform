from __future__ import annotations

import logging
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import func, select

from ..config import Settings, get_settings
from ..database import get_session_factory
from ..excel.headers import value_at
from ..excel.import_workbook import WorkbookImportError, inspect_workbook, iter_rows
from ..excel.legacy_ingestion import ingest_legacy_file
from ..excel.path_mapping import is_system_link, resolve_legacy_path
from ..models.customer import Customer
from ..models.import_issue import ImportIssue
from ..models.import_job import ImportJob
from ..models.user import User
from ..services import app_settings as app_settings_service
from ..services import audit
from ..services.arabic import build_customer_search_text
from ..services.attachments import store_imported_file  # noqa: F401  (reuse via legacy module)
from ..services.blocks import InvalidBlock, block_key, clean_block
from ..services.blocks import block_sort_key as make_block_sort_key
from ..services.house_number import (
    InvalidHouseNumber,
    house_number_sort_key,
    validate_house_number,
)
from ..services.phone import InvalidPhone as PhoneValueError
from ..services.phone import normalize_phone
from .customers import record_owner_history

logger = logging.getLogger("records.excel_import")


def _add_issue(
    db,
    job: ImportJob,
    row_number: int,
    house_number: str | None,
    issue_type: str,
    value: str | None,
    message: str,
) -> None:
    db.add(
        ImportIssue(
            job_id=job.id,
            row_number=row_number,
            house_number=house_number,
            issue_type=issue_type,
            value=value,
            message=message,
        )
    )
    job.issues_count += 1


def _apply_row(
    db,
    job: ImportJob,
    row_number: int,
    header_map,
    values,
    settings: Settings,
    seen_keys: set[tuple[str, str]],
    seen_files: set[str],
    policy=None,
) -> None:
    raw_value = value_at(values, header_map.raw_index)
    canonical_value = value_at(values, header_map.canonical_index)
    house_input = raw_value or canonical_value

    if not house_input:
        _add_issue(
            db, job, row_number, None, "invalid_row", None, "A house number is required."
        )
        return

    try:
        canonical = validate_house_number(house_input)
    except InvalidHouseNumber as exc:
        _add_issue(db, job, row_number, house_input, "invalid_row", house_input, str(exc))
        return

    block_value = (
        value_at(values, header_map.block_index)
        if header_map.block_index is not None
        else ""
    )
    try:
        cleaned_block = clean_block(block_value)
    except InvalidBlock as exc:
        _add_issue(
            db, job, row_number, house_input, "invalid_row", block_value, str(exc)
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
            db, job, row_number, house_input, "invalid_row", phone_value, str(exc)
        )
        return
    cleaned_location = str(location_value or "").strip()
    if len(cleaned_location) > 255:
        _add_issue(
            db,
            job,
            row_number,
            house_input,
            "invalid_row",
            location_value,
            "location must be at most 255 characters",
        )
        return

    key = (block_key(cleaned_block), canonical)
    if key in seen_keys:
        _add_issue(
            db,
            job,
            row_number,
            house_input,
            "duplicate_row",
            house_input,
            "This house number already appeared earlier in the workbook for this block.",
        )
        return

    name = value_at(values, header_map.name_index)
    notes = value_at(values, header_map.notes_index)
    extras = {
        header: value_at(values, index)
        for index, header in header_map.extras
        if value_at(values, index)
    }

    customer = db.execute(
        select(Customer).where(
            Customer.canonical_house_number == canonical,
            func.lower(func.btrim(Customer.block)) == block_key(cleaned_block),
        )
    ).scalar_one_or_none()

    if customer is None:
        if not name:
            _add_issue(
                db,
                job,
                row_number,
                house_input,
                "invalid_row",
                house_input,
                "A name is required for a new customer.",
            )
            return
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
        job.created_count += 1
    else:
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
        job.updated_count += 1
        db.flush()

    seen_keys.add(key)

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
                row_number,
                house_input,
                resolution.issue_type,
                value,
                resolution.message or "The reference could not be used.",
            )
            continue
        assert resolution.path is not None
        key = str(resolution.path).lower()
        if key in seen_files:
            _add_issue(
                db,
                job,
                row_number,
                house_input,
                "duplicate_file",
                value,
                "This file was already copied earlier in the import.",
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
            _add_issue(db, job, row_number, house_input, code, value, message)
            continue
        if attachment is not None:
            seen_files.add(key)
            job.files_ingested_count += 1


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


def _fail(db, job_id, message: str) -> None:
    db.rollback()
    job = db.get(ImportJob, job_id)
    if job is None:
        return
    job.status = "failed"
    job.error_message = message[:500]
    job.finished_at = datetime.now(UTC)
    db.flush()
    _audit_import(db, job, "import.failed")
    db.commit()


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

        try:
            inspection = inspect_workbook(path, settings.max_import_rows)
            job.total_rows = inspection.data_rows
            db.commit()

            for row_number, header_map, values in iter_rows(path):
                try:
                    with db.begin_nested():
                        _apply_row(
                            db,
                            job,
                            row_number,
                            header_map,
                            values,
                            settings,
                            seen_keys,
                            seen_files,
                            policy,
                        )
                except Exception:
                    logger.exception(
                        "import row failed", extra={"event": "import_row_failed"}
                    )
                    _add_issue(
                        db,
                        job,
                        row_number,
                        None,
                        "invalid_row",
                        None,
                        "The row could not be processed.",
                    )
                job.processed_rows += 1
                db.commit()

            job.status = "completed"
            job.finished_at = datetime.now(UTC)
            db.flush()
            _audit_import(db, job, "import.completed")
            db.commit()
        except WorkbookImportError as exc:
            _fail(db, job_id, exc.detail)
        except Exception:
            logger.exception("import job failed", extra={"event": "import_job_failed"})
            _fail(db, job_id, "The import failed while processing the workbook.")


def run_import_job(job_id) -> None:
    process_job(job_id)
