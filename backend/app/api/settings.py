from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from ..auth.dependencies import require_admin_permission
from ..database import get_session
from ..models.user import User
from ..schemas.app_settings import SettingsUpdate
from ..schemas.errors import ValidationFailure
from ..services import app_settings as settings_service
from ..services import audit

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _etag(version: int) -> str:
    return f'"{version}"'


@router.get("/public")
def read_public_settings(
    request: Request,
    db: Session = Depends(get_session),
):
    settings = settings_service.get_or_create_default(db)
    etag = _etag(settings.version)
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag, "Cache-Control": "no-cache"})
    return JSONResponse(
        content=settings_service.public_payload(settings).model_dump(mode="json"),
        headers={"ETag": etag, "Cache-Control": "no-cache"},
    )


@router.get("")
def read_settings(
    db: Session = Depends(get_session),
    user: User = Depends(require_admin_permission("settings.manage")),
):
    settings = settings_service.get_or_create_default(db)
    return settings_service.admin_payload(db, settings).model_dump(mode="json")


@router.put("")
def update_settings(
    payload: SettingsUpdate,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_admin_permission("settings.manage")),
):
    try:
        settings = settings_service.update_settings(
            db,
            actor=user,
            payload=payload,
            source=audit.source_from_request(request),
        )
    except ValidationFailure:
        raise
    return settings_service.admin_payload(db, settings).model_dump(mode="json")
