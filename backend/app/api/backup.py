from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from ..auth.dependencies import require_admin_permission
from ..database import get_session
from ..models.user import User
from ..schemas.backup import BackupRestoreRequest, BackupSettingsUpdate
from ..schemas.errors import ValidationFailure
from ..services import audit
from ..services import backup_restore as backup_restore_service
from ..services import backup_settings as backup_settings_service
from ..services import backup_status as backup_status_service

router = APIRouter(prefix="/api/backup", tags=["backup"])


@router.get("/settings")
def read_backup_settings(
    db: Session = Depends(get_session),
    _user: User = Depends(require_admin_permission("backup.manage")),
):
    settings = backup_settings_service.get_or_create_default(db)
    return backup_settings_service.admin_payload(db, settings).model_dump(mode="json")


@router.put("/settings")
def update_backup_settings(
    payload: BackupSettingsUpdate,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_admin_permission("backup.manage")),
):
    settings = backup_settings_service.update_settings(
        db,
        actor=user,
        payload=payload,
        source=audit.source_from_request(request),
    )
    return backup_settings_service.admin_payload(db, settings).model_dump(mode="json")


@router.get("/status")
def read_backup_status(
    db: Session = Depends(get_session),
    _user: User = Depends(require_admin_permission("backup.view")),
):
    return backup_status_service.collect_status(db).model_dump(mode="json")


@router.get("/sets")
def list_backup_sets(
    _user: User = Depends(require_admin_permission("backup.manage")),
):
    return {"sets": backup_restore_service.list_sets()}


@router.get("/restore/status")
def restore_status():
    return backup_restore_service.state_snapshot()


@router.post("/restore")
def start_restore(
    payload: BackupRestoreRequest,
    _user: User = Depends(require_admin_permission("backup.manage")),
):
    if payload.confirmation.strip() != payload.set_name.strip():
        raise ValidationFailure(
            "اكتب اسم النسخة كما هو للتأكيد.",
            [{"loc": ["body", "confirmation"], "msg": "must match set_name"}],
        )
    try:
        return backup_restore_service.start_restore(
            payload.set_name.strip(), _user.username
        )
    except backup_restore_service.RestoreError as exc:
        raise ValidationFailure(str(exc), [{"loc": ["body", "set_name"], "msg": str(exc)}]) from exc
