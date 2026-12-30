from __future__ import annotations

import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Request, Response, UploadFile
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from ..auth.dependencies import require_permission
from ..config import get_settings
from ..database import get_session
from ..excel.import_workbook import WorkbookImportError, inspect_workbook
from ..excel.register_workbook import RegisterColumnError
from ..excel.report_workbook import build_issues_report
from ..models.user import User
from ..schemas.errors import ExcelInputError, ImportAlreadyRunning, ValidationFailure
from ..schemas.excel import issue_to_public, job_to_public
from ..services import audit
from ..services.attachment_paths import resolve_stored_path
from ..services.attachment_storage import write_stream
from ..services.excel_export import build_export, build_register_export
from ..services.excel_import import run_import_job
from ..services.file_types import RejectedFile
from ..services.import_jobs import (
    all_issues,
    create_job,
    get_job,
    list_issue_groups,
    list_issues,
    list_jobs,
)

router = APIRouter(prefix="/api/excel", tags=["excel"])

XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _cleanup(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
        path.parent.rmdir()
    except OSError:
        pass


@router.get("/export")
def export_customers(
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("excel.export")),
):
    content, filename = build_export(db)
    return Response(
        content=content,
        media_type=XLSX_MEDIA_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/export-register")
def export_register(
    columns: str | None = None,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("excel.export")),
):
    try:
        content, filename = build_register_export(db, columns)
    except RegisterColumnError as exc:
        raise ValidationFailure(
            str(exc), [{"loc": ["query", "columns"], "msg": str(exc)}]
        ) from exc
    return Response(
        content=content,
        media_type=XLSX_MEDIA_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/import", status_code=202)
def import_customers(
    background_tasks: BackgroundTasks,
    request: Request,
    file: UploadFile = File(...),
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("excel.import")),
):
    settings = get_settings()
    filename = Path((file.filename or "").replace("\\", "/")).name
    if not filename.lower().endswith(".xlsx"):
        raise ExcelInputError("not_xlsx", "Only .xlsx workbooks can be imported.")

    job_id = uuid.uuid4()
    stored_path = f"{job_id}/workbook.xlsx"
    destination = resolve_stored_path(settings.import_staging_root, stored_path)

    try:
        write_stream(
            file.file,
            destination,
            settings.max_workbook_bytes,
            settings.upload_chunk_bytes,
        )
    except RejectedFile as exc:
        _cleanup(destination)
        if exc.code == "file_too_large":
            raise ExcelInputError(
                "workbook_too_large",
                "The workbook is larger than the configured 50 MB limit.",
                {"max_bytes": settings.max_workbook_bytes},
            ) from exc
        raise ExcelInputError("not_xlsx", "The workbook could not be read.") from exc
    finally:
        file.file.close()

    with destination.open("rb") as stream:
        if stream.read(4) != b"PK\x03\x04":
            _cleanup(destination)
            raise ExcelInputError("not_xlsx", "The file is not a valid .xlsx workbook.")

    try:
        inspect_workbook(destination, settings.max_import_rows)
    except WorkbookImportError as exc:
        _cleanup(destination)
        if exc.code == "missing_columns":
            raise ExcelInputError(
                "missing_columns",
                exc.detail,
                {"missing": ["house number"]},
            ) from exc
        raise ExcelInputError(exc.code, exc.detail) from exc

    try:
        job = create_job(
            db,
            filename=filename or "import.xlsx",
            stored_path=stored_path,
            created_by=user.id,
            job_id=job_id,
            audit_actor=user,
            audit_source=audit.source_from_request(request),
        )
    except ImportAlreadyRunning:
        _cleanup(destination)
        raise

    background_tasks.add_task(run_import_job, job.id)
    payload = {"job": job_to_public(job).model_dump(mode="json")}
    return JSONResponse(status_code=202, content=payload)


@router.get("/jobs")
def get_jobs(
    page: int = 1,
    page_size: int = 20,
    status: str | None = None,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("excel.import")),
):
    items, total, pages = list_jobs(db, page=page, page_size=page_size, status=status)
    return {
        "items": [job_to_public(job).model_dump(mode="json") for job in items],
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": pages,
    }


@router.get("/jobs/{job_id}")
def get_job_detail(
    job_id: uuid.UUID,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("excel.import")),
):
    job = get_job(db, job_id)
    return job_to_public(job).model_dump(mode="json")


@router.get("/jobs/{job_id}/issues")
def get_job_issues(
    job_id: uuid.UUID,
    page: int = 1,
    page_size: int = 50,
    type: str | None = None,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("excel.import")),
):
    items, total, pages = list_issues(
        db, job_id, page=page, page_size=page_size, issue_type=type
    )
    return {
        "items": [issue_to_public(issue).model_dump(mode="json") for issue in items],
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": pages,
    }


@router.get("/jobs/{job_id}/issue-groups")
def get_job_issue_groups(
    job_id: uuid.UUID,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("excel.import")),
):
    return {"groups": list_issue_groups(db, job_id)}


@router.get("/jobs/{job_id}/report.xlsx")
def get_job_report(
    job_id: uuid.UUID,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("excel.import")),
):
    get_job(db, job_id)
    content = build_issues_report(all_issues(db, job_id))
    return Response(
        content=content,
        media_type=XLSX_MEDIA_TYPE,
        headers={
            "Content-Disposition": f'attachment; filename="import-{job_id}-issues.xlsx"'
        },
    )
