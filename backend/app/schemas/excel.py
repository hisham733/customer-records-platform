from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel

from ..models.import_issue import ImportIssue
from ..models.import_job import ImportJob


class JobPublic(BaseModel):
    id: uuid.UUID
    filename: str
    status: str
    total_rows: int
    processed_rows: int
    created_count: int
    updated_count: int
    files_ingested_count: int
    issues_count: int
    created_by: uuid.UUID | None
    error_message: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class JobList(BaseModel):
    items: list[JobPublic]
    page: int
    page_size: int
    total: int
    pages: int


class IssuePublic(BaseModel):
    id: uuid.UUID
    row_number: int
    house_number: str | None
    block: str | None
    issue_type: str
    issue_code: str | None
    value: str | None
    message: str


class IssueList(BaseModel):
    items: list[IssuePublic]
    page: int
    page_size: int
    total: int
    pages: int


class IssueGroup(BaseModel):
    code: str
    issue_type: str
    label: str
    count: int
    rows: list[int]


class IssueGroupList(BaseModel):
    groups: list[IssueGroup]


def issue_to_public(issue: ImportIssue) -> IssuePublic:
    return IssuePublic(
        id=issue.id,
        row_number=issue.row_number,
        house_number=issue.house_number,
        block=issue.block,
        issue_type=issue.issue_type,
        issue_code=issue.issue_code or issue.issue_type,
        value=issue.value,
        message=issue.message,
    )


def job_to_public(job: ImportJob) -> JobPublic:
    return JobPublic(
        id=job.id,
        filename=job.filename,
        status=job.status,
        total_rows=job.total_rows,
        processed_rows=job.processed_rows,
        created_count=job.created_count,
        updated_count=job.updated_count,
        files_ingested_count=job.files_ingested_count,
        issues_count=job.issues_count,
        created_by=job.created_by,
        error_message=job.error_message,
        created_at=job.created_at,
        started_at=job.started_at,
        finished_at=job.finished_at,
    )
