from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..auth.dependencies import require_admin_permission
from ..database import get_session
from ..models.user import User
from ..services import audit

router = APIRouter(prefix="/api/audit", tags=["audit"])


@router.get("/events")
def list_audit_events(
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    action: str | None = None,
    actor: str | None = None,
    page: int = 1,
    page_size: int = 50,
    db: Session = Depends(get_session),
    _user: User = Depends(require_admin_permission("audit.view")),
):
    result = audit.query_events(
        db,
        from_date=from_date,
        to_date=to_date,
        action=action,
        actor=actor,
        page=page,
        page_size=page_size,
    )
    return result.model_dump(mode="json")
