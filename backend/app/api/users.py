from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from ..auth.dependencies import require_admin
from ..database import get_session
from ..models.user import User
from ..schemas.auth import user_to_public
from ..schemas.users import ResetPasswordRequest, UserCreate, UserUpdate
from ..services import audit
from ..services import users as user_service

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("")
def list_users(
    q: str | None = None,
    role: str | None = None,
    is_active: bool | None = None,
    db: Session = Depends(get_session),
    _actor: User = Depends(require_admin),
):
    users = user_service.list_users(db, q=q, role=role, is_active=is_active)
    return {"users": [user_to_public(user).model_dump(mode="json") for user in users]}


@router.post("", status_code=201)
def create_user(
    payload: UserCreate,
    request: Request,
    db: Session = Depends(get_session),
    actor: User = Depends(require_admin),
):
    user = user_service.create_user(
        db, payload, actor, audit_source=audit.source_from_request(request)
    )
    return user_to_public(user).model_dump(mode="json")


@router.patch("/{user_id}")
def update_user(
    user_id: uuid.UUID,
    payload: UserUpdate,
    request: Request,
    db: Session = Depends(get_session),
    actor: User = Depends(require_admin),
):
    target = user_service.get_user(db, user_id)
    user = user_service.update_user(
        db, target, payload, actor, audit_source=audit.source_from_request(request)
    )
    return user_to_public(user).model_dump(mode="json")


@router.delete("/{user_id}", status_code=204)
def delete_user(
    user_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_session),
    actor: User = Depends(require_admin),
):
    target = user_service.get_user(db, user_id)
    user_service.delete_user(
        db, target, actor, audit_source=audit.source_from_request(request)
    )
    return Response(status_code=204)


@router.post("/{user_id}/reset-password", status_code=204)
def reset_password(
    user_id: uuid.UUID,
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_session),
    actor: User = Depends(require_admin),
):
    target = user_service.get_user(db, user_id)
    user_service.reset_password(
        db,
        target,
        payload.new_password,
        actor=actor,
        audit_source=audit.source_from_request(request),
    )
    return Response(status_code=204)
