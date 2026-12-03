from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from ..auth.authentication import authenticate_user
from ..auth.dependencies import get_current_user
from ..auth.passwords import hash_password, validate_password_length, verify_password
from ..auth.sessions import create_session, revoke_session, revoke_user_sessions
from ..config import get_settings
from ..database import get_session
from ..models.user import User
from ..schemas.auth import ChangePasswordRequest, LoginRequest, user_to_public
from ..schemas.errors import (
    InvalidCredentials,
    InvalidCurrentPassword,
    ValidationFailure,
)
from ..services import audit

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_session),
):
    settings = get_settings()
    try:
        user = authenticate_user(db, payload.username, payload.password, settings)
    except InvalidCredentials as exc:
        try:
            audit.record_login(
                db,
                username=payload.username,
                success=False,
                reason=exc.code,
                source=audit.source_from_request(request),
            )
        except Exception:
            db.rollback()
        raise
    token, _session = create_session(db, user, settings)
    try:
        audit.record_login(
            db,
            username=user.username,
            success=True,
            user=user,
            source=audit.source_from_request(request),
        )
    except Exception:
        db.rollback()
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_max_hours * 3600,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    return {"user": user_to_public(user).model_dump(mode="json")}


@router.post("/logout", status_code=204)
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_session),
):
    settings = get_settings()
    revoke_session(db, request.cookies.get(settings.session_cookie_name))
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    response.status_code = 204
    return response


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"user": user_to_public(user).model_dump(mode="json")}


@router.post("/change-password", status_code=204)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_session),
    user: User = Depends(get_current_user),
):
    settings = get_settings()
    if not verify_password(user.password_hash, payload.current_password):
        raise InvalidCurrentPassword("Current password is not correct")

    try:
        validate_password_length(payload.new_password, settings.password_min_length)
    except ValueError as exc:
        raise ValidationFailure(str(exc), [{"msg": str(exc)}]) from exc

    if payload.new_password == payload.current_password:
        message = "New password must differ from the current password"
        raise ValidationFailure(message, [{"msg": message}])

    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    user.password_changed_at = datetime.now(UTC)
    user.failed_login_count = 0
    user.locked_until = None
    db.flush()
    audit.record(
        db,
        actor=user,
        action="auth.password_changed",
        entity_type="user",
        entity_id=str(user.id),
        metadata={"username": user.username},
        source=audit.source_from_request(request),
    )
    db.commit()

    keep_session_id = getattr(request.state, "session_id", None)
    revoke_user_sessions(db, user.id, keep_session_id=keep_session_id)

    response.status_code = 204
    return response
