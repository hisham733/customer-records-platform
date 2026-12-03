from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from ..auth.dependencies import require_password_changed
from ..models.user import User
from ..services.status import collect_status, overall_failed

router = APIRouter(tags=["status"])


@router.get("/api/status")
def get_status(_user: User = Depends(require_password_changed)):
    status = collect_status()
    return JSONResponse(
        status_code=503 if overall_failed(status) else 200,
        content=status,
    )
