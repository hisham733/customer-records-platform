from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..auth.dependencies import require_admin_permission
from ..database import get_session
from ..models.user import User
from ..services import data_quality as data_quality_service

router = APIRouter(prefix="/api/data-quality", tags=["data-quality"])


@router.get("/summary")
def get_summary(
    db: Session = Depends(get_session),
    _user: User = Depends(require_admin_permission("data_quality.view")),
):
    return data_quality_service.summary(db).model_dump(mode="json")


@router.get("/duplicates")
def get_duplicates(
    page: int = Query(default=1),
    page_size: int = Query(default=25),
    db: Session = Depends(get_session),
    _user: User = Depends(require_admin_permission("data_quality.view")),
):
    return data_quality_service.duplicate_groups(
        db, page=page, page_size=page_size
    ).model_dump(mode="json")


@router.get("/invalid-houses")
def get_invalid_houses(
    page: int = Query(default=1),
    page_size: int = Query(default=50),
    db: Session = Depends(get_session),
    _user: User = Depends(require_admin_permission("data_quality.view")),
):
    return data_quality_service.invalid_houses(
        db, page=page, page_size=page_size
    ).model_dump(mode="json")


@router.get("/missing-block")
def get_missing_block(
    page: int = Query(default=1),
    page_size: int = Query(default=50),
    db: Session = Depends(get_session),
    _user: User = Depends(require_admin_permission("data_quality.view")),
):
    return data_quality_service.missing_block(
        db, page=page, page_size=page_size
    ).model_dump(mode="json")
