from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..auth.dependencies import require_permission
from ..database import get_session
from ..models.user import User
from ..services import overview

router = APIRouter(tags=["overview"])


@router.get("/api/overview")
def get_overview(
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("customers.view")),
):
    return overview.build_overview(db, user)
