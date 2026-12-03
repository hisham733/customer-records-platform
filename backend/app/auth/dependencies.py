from __future__ import annotations

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_session
from ..models.user import User
from ..schemas.errors import Forbidden, NotAuthenticated, PasswordChangeRequired
from ..services.permissions import has_permission
from .sessions import validate_session


def get_current_user(request: Request, db: Session = Depends(get_session)) -> User:
    settings = get_settings()
    token = request.cookies.get(settings.session_cookie_name)
    result = validate_session(db, token, settings)
    if result is None:
        raise NotAuthenticated("Sign in to continue")
    session, user = result
    request.state.session_id = session.id
    return user


def require_authenticated(user: User = Depends(get_current_user)) -> User:
    return user


def require_password_changed(user: User = Depends(get_current_user)) -> User:
    if user.must_change_password:
        raise PasswordChangeRequired()
    return user


def require_permission(permission: str):
    def dependency(user: User = Depends(require_password_changed)) -> User:
        if not has_permission(user, permission):
            raise Forbidden(permission)
        return user

    return dependency


def require_admin(user: User = Depends(require_password_changed)) -> User:
    if user.role != "admin":
        raise Forbidden("users.manage")
    return user


def require_admin_permission(permission: str):
    def dependency(user: User = Depends(require_password_changed)) -> User:
        if user.role != "admin" or not has_permission(user, permission):
            raise Forbidden(permission)
        return user

    return dependency


def require_permissions(*permissions: str):
    def dependency(user: User = Depends(require_password_changed)) -> User:
        for permission in permissions:
            if not has_permission(user, permission):
                raise Forbidden(permission)
        return user

    return dependency
