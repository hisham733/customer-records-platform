from __future__ import annotations

import math
from datetime import UTC, datetime

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_session_factory
from ..messages_ar import issue_label
from ..models.import_issue import ImportIssue
from ..models.import_job import ImportJob
from ..schemas.errors import ImportAlreadyRunning, NotFound, ValidationFailure
from . import audit

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100
ACTIVE_STATUSES = ("queued", "running")


def get_job(db: Session, job_id) -> ImportJob:
    job = db.get(ImportJob, job_id)
    if job is None:
        raise NotFound("Import job not found")
    return job


def get_active_job(db: Session) -> ImportJob | None:
    return db.execute(
        select(ImportJob).where(ImportJob.status.in_(ACTIVE_STATUSES)).limit(1)
    ).scalar_one_or_none()


def create_job(
    db: Session,
    *,
    filename: str,
    stored_path: str,
    created_by,
    job_id=None,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> ImportJob:
    active = get_active_job(db)
    if active is not None:
        raise ImportAlreadyRunning(str(active.id))

    job = ImportJob(
        id=job_id,
        filename=filename,
        stored_path=stored_path,
        status="queued",
        created_by=created_by,
    )
    db.add(job)
    try:
        db.flush()
        if audit_actor is not None:
            audit.record(
                db,
                actor=audit_actor,
                action="import.started",
                entity_type="import_job",
                entity_id=str(job.id),
                metadata={"filename": filename},
                source=audit_source,
            )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        active = get_active_job(db)
        raise ImportAlreadyRunning(str(active.id) if active else None) from exc
    db.refresh(job)
    return job


def list_jobs(
    db: Session, *, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, status: str | None = None
) -> tuple[list[ImportJob], int, int]:
    if page < 1:
        raise ValidationFailure("page must be at least 1", [{"loc": ["query", "page"]}])
    if page_size < 1 or page_size > MAX_PAGE_SIZE:
        raise ValidationFailure(
            f"page_size must be between 1 and {MAX_PAGE_SIZE}",
            [{"loc": ["query", "page_size"]}],
        )
    statement = select(ImportJob)
    if status is not None:
        if status not in ("queued", "running", "completed", "failed"):
            raise ValidationFailure(
                "status must be queued, running, completed, or failed",
                [{"loc": ["query", "status"]}],
            )
        statement = statement.where(ImportJob.status == status)
    total = db.execute(select(func.count()).select_from(statement.subquery())).scalar_one()
    items = list(
        db.execute(
            statement.order_by(ImportJob.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).scalars()
    )
    pages = math.ceil(total / page_size) if total else 0
    return items, total, pages


def list_issues(
    db: Session,
    job_id,
    *,
    page: int = 1,
    page_size: int = 50,
    issue_type: str | None = None,
) -> tuple[list[ImportIssue], int, int]:
    get_job(db, job_id)
    if page < 1:
        raise ValidationFailure("page must be at least 1", [{"loc": ["query", "page"]}])
    if page_size < 1 or page_size > 200:
        raise ValidationFailure(
            "page_size must be between 1 and 200", [{"loc": ["query", "page_size"]}]
        )
    statement = select(ImportIssue).where(ImportIssue.job_id == job_id)
    if issue_type:
        statement = statement.where(ImportIssue.issue_type == issue_type)
    total = db.execute(select(func.count()).select_from(statement.subquery())).scalar_one()
    items = list(
        db.execute(
            statement.order_by(ImportIssue.row_number, ImportIssue.created_at)
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).scalars()
    )
    pages = math.ceil(total / page_size) if total else 0
    return items, total, pages


def list_issue_groups(db: Session, job_id) -> list[dict]:
    get_job(db, job_id)
    code = func.coalesce(ImportIssue.issue_code, ImportIssue.issue_type)
    rows = db.execute(
        select(
            code.label("code"),
            ImportIssue.issue_type,
            func.count(),
            func.array_agg(ImportIssue.row_number),
        )
        .where(ImportIssue.job_id == job_id)
        .group_by(code, ImportIssue.issue_type)
    ).all()
    groups = [
        {
            "code": group_code,
            "issue_type": issue_type,
            "label": issue_label(group_code),
            "count": int(count),
            "rows": sorted({int(row) for row in row_numbers}),
        }
        for group_code, issue_type, count, row_numbers in rows
    ]
    groups.sort(key=lambda group: (-group["count"], group["code"]))
    return groups


def all_issues(db: Session, job_id) -> list[ImportIssue]:
    get_job(db, job_id)
    return list(
        db.execute(
            select(ImportIssue)
            .where(ImportIssue.job_id == job_id)
            .order_by(ImportIssue.row_number, ImportIssue.created_at)
        ).scalars()
    )


def mark_stale_jobs_failed() -> int:
    session_factory = get_session_factory()
    now = datetime.now(UTC)
    with session_factory() as db:
        result = db.execute(
            update(ImportJob)
            .where(ImportJob.status.in_(ACTIVE_STATUSES))
            .values(
                status="failed",
                error_message="The import was interrupted by a restart. Re-run the workbook.",
                finished_at=now,
            )
        )
        db.commit()
        return int(result.rowcount or 0)
