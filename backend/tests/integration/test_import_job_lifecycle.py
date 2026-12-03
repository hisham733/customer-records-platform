from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import select

from app.models.import_issue import ImportIssue
from app.models.import_job import ImportJob
from app.services.import_jobs import mark_stale_jobs_failed
from tests.conftest import login, requires_db

pytestmark = requires_db


def test_stale_jobs_are_failed_on_restart(db, admin):
    job = ImportJob(
        id=uuid.uuid4(),
        filename="interrupted.xlsx",
        stored_path=f"{uuid.uuid4()}/workbook.xlsx",
        status="running",
        total_rows=10,
        processed_rows=3,
        created_by=admin.id,
    )
    db.add(job)
    db.commit()

    marked = mark_stale_jobs_failed()
    assert marked == 1

    db.expire_all()
    refreshed = db.get(ImportJob, job.id)
    assert refreshed is not None
    assert refreshed.status == "failed"
    assert refreshed.error_message is not None
    assert refreshed.finished_at is not None


def test_completed_jobs_and_issues_survive_a_new_session(db, admin):
    from app.database import get_session_factory

    job = ImportJob(
        id=uuid.uuid4(),
        filename="done.xlsx",
        stored_path=f"{uuid.uuid4()}/workbook.xlsx",
        status="completed",
        total_rows=1,
        processed_rows=1,
        created_count=1,
        issues_count=1,
        created_by=admin.id,
        started_at=datetime.now(UTC),
        finished_at=datetime.now(UTC),
    )
    db.add(job)
    db.flush()
    db.add(
        ImportIssue(
            job_id=job.id,
            row_number=2,
            house_number="41",
            issue_type="invalid_row",
            value="41",
            message="A name is required for a new customer.",
        )
    )
    db.commit()

    with get_session_factory()() as fresh:
        stored = fresh.get(ImportJob, job.id)
        assert stored is not None
        assert stored.status == "completed"
        issues = list(
            fresh.execute(select(ImportIssue).where(ImportIssue.job_id == job.id)).scalars()
        )
        assert len(issues) == 1


def test_excel_import_permission_gates_the_endpoint(client, db, import_staging_root):
    from tests.conftest import make_user

    make_user(db, username="excelonly", password="excel-only-pass-1", permissions=[])
    assert login(client, "excelonly", "excel-only-pass-1").status_code == 200
    assert client.get("/api/excel/jobs").status_code == 403
