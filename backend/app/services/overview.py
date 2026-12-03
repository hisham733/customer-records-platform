from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models.attachment import Attachment
from ..models.customer import Customer
from ..models.import_job import ImportJob
from ..models.user import User
from . import audit, backup_status, data_quality
from .permissions import has_permission

RECENT_CUSTOMERS = 5
RECENT_EVENTS = 6
TREND_WEEKS = 8
TREND_DAYS = 7


def _week_starts(now: datetime) -> list[date]:
    today = now.date()
    current_monday = today - timedelta(days=today.weekday())
    return [
        current_monday - timedelta(weeks=offset)
        for offset in range(TREND_WEEKS - 1, -1, -1)
    ]


def _week_bucket(column):
    return func.date_trunc("week", func.timezone("UTC", column))


def _cumulative_counts(db: Session, model, week_starts: list[date]) -> list[int]:
    window_start = datetime.combine(week_starts[0], time.min, tzinfo=UTC)
    before = (
        db.scalar(
            select(func.count())
            .select_from(model)
            .where(model.created_at < window_start)
        )
        or 0
    )
    bucket = _week_bucket(model.created_at)
    rows = db.execute(
        select(bucket, func.count())
        .where(model.created_at >= window_start)
        .group_by(bucket)
    ).all()
    per_week = {row[0].date(): int(row[1]) for row in rows}
    total = int(before)
    series: list[int] = []
    for start in week_starts:
        total += per_week.get(start, 0)
        series.append(total)
    return series


def _cumulative_storage(db: Session, week_starts: list[date]) -> list[int]:
    window_start = datetime.combine(week_starts[0], time.min, tzinfo=UTC)
    before = (
        db.scalar(
            select(func.coalesce(func.sum(Attachment.file_size_bytes), 0)).where(
                Attachment.created_at < window_start
            )
        )
        or 0
    )
    bucket = _week_bucket(Attachment.created_at)
    rows = db.execute(
        select(bucket, func.coalesce(func.sum(Attachment.file_size_bytes), 0))
        .where(Attachment.created_at >= window_start)
        .group_by(bucket)
    ).all()
    per_week = {row[0].date(): int(row[1]) for row in rows}
    total = int(before)
    series: list[int] = []
    for start in week_starts:
        total += per_week.get(start, 0)
        series.append(total)
    return series


def _daily_uploads(db: Session, now: datetime) -> list[int]:
    today = now.date()
    first_day = today - timedelta(days=TREND_DAYS - 1)
    window_start = datetime.combine(first_day, time.min, tzinfo=UTC)
    bucket = func.date_trunc("day", func.timezone("UTC", Attachment.created_at))
    rows = db.execute(
        select(bucket, func.count())
        .where(Attachment.created_at >= window_start)
        .group_by(bucket)
    ).all()
    per_day = {row[0].date(): int(row[1]) for row in rows}
    return [
        per_day.get(today - timedelta(days=offset), 0)
        for offset in range(TREND_DAYS - 1, -1, -1)
    ]


def _recent_customers(db: Session) -> list[dict]:
    statement = (
        select(Customer, func.count(Attachment.id).label("attachment_count"))
        .outerjoin(Attachment, Attachment.customer_id == Customer.id)
        .group_by(Customer.id)
        .order_by(
            Customer.block_sort_key,
            Customer.house_number_sort_key,
            Customer.id,
        )
        .limit(RECENT_CUSTOMERS)
    )
    rows = db.execute(statement).all()
    return [
        {
            "id": str(customer.id),
            "canonical_house_number": customer.canonical_house_number,
            "full_name": customer.full_name,
            "block": customer.block,
            "attachment_count": int(count or 0),
            "updated_at": customer.updated_at,
        }
        for customer, count in rows
    ]


def _last_import(db: Session) -> dict | None:
    job = (
        db.execute(select(ImportJob).order_by(ImportJob.created_at.desc()).limit(1))
        .scalars()
        .first()
    )
    if job is None:
        return None
    return {
        "id": str(job.id),
        "filename": job.filename,
        "status": job.status,
        "total_rows": job.total_rows,
        "created_count": job.created_count,
        "updated_count": job.updated_count,
        "issues_count": job.issues_count,
        "created_at": job.created_at,
        "finished_at": job.finished_at,
    }


def build_overview(db: Session, user: User) -> dict:
    now = datetime.now(UTC)
    since = datetime.combine(
        now.date() - timedelta(days=TREND_DAYS - 1), time.min, tzinfo=UTC
    )

    customers_total = db.scalar(select(func.count()).select_from(Customer)) or 0
    documents_total = db.scalar(select(func.count()).select_from(Attachment)) or 0
    storage_bytes = (
        db.scalar(select(func.coalesce(func.sum(Attachment.file_size_bytes), 0))) or 0
    )
    uploads_this_week = (
        db.scalar(
            select(func.count())
            .select_from(Attachment)
            .where(Attachment.created_at >= since)
        )
        or 0
    )

    week_starts = _week_starts(now)

    payload: dict = {
        "customers_total": int(customers_total),
        "documents_total": int(documents_total),
        "storage_bytes": int(storage_bytes),
        "uploads_this_week": int(uploads_this_week),
        "trends": {
            "customers": _cumulative_counts(db, Customer, week_starts),
            "documents": _cumulative_counts(db, Attachment, week_starts),
            "storage": _cumulative_storage(db, week_starts),
            "uploads": _daily_uploads(db, now),
        },
        "recent_customers": _recent_customers(db),
        "activity": None,
        "data_quality": None,
        "backup": None,
        "last_import": None,
    }

    if has_permission(user, "audit.view"):
        page = audit.query_events(db, page=1, page_size=RECENT_EVENTS)
        payload["activity"] = [event.model_dump(mode="json") for event in page.items]

    if has_permission(user, "data_quality.view"):
        payload["data_quality"] = data_quality.summary(db).model_dump(mode="json")

    if has_permission(user, "backup.view"):
        payload["backup"] = backup_status.collect_status(db).model_dump(mode="json")

    if has_permission(user, "excel.import"):
        payload["last_import"] = _last_import(db)

    return payload
