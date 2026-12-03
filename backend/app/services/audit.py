from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from typing import Any

from fastapi import Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..models.audit_event import AuditEvent
from ..models.user import User
from ..schemas.audit import (
    AuditActor,
    AuditEntity,
    AuditEventPage,
    AuditEventPublic,
)
from ..schemas.audit import (
    AuditSource as AuditSourcePublic,
)
from ..schemas.errors import ValidationFailure

ACTIONS: tuple[str, ...] = (
    "auth.login_succeeded",
    "auth.login_failed",
    "auth.password_changed",
    "customer.created",
    "customer.updated",
    "customer.deleted",
    "customer.merged",
    "customer.owner_changed",
    "attachment.uploaded",
    "attachment.deleted",
    "attachment.merged",
    "attachment.shared",
    "attachment.share_cancelled",
    "import.started",
    "import.completed",
    "import.failed",
    "user.created",
    "user.updated",
    "user.deleted",
    "user.password_reset",
    "branding.updated",
    "branding.reset",
    "settings.updated",
    "backup.settings_updated",
    "backup.restored",
)
_ACTION_SET = frozenset(ACTIONS)


@dataclass(frozen=True)
class AuditSource:
    ip: str | None = None
    user_agent: str | None = None


def source_from_request(request: Request) -> AuditSource:
    ip = request.client.host if request.client is not None else None
    user_agent = request.headers.get("user-agent")
    return AuditSource(ip=(ip or None), user_agent=(user_agent[:512] if user_agent else None))


def _text(value: str | None, maximum: int) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned[:maximum] if cleaned else None


def record(
    db: Session,
    *,
    actor: User | None,
    action: str,
    entity_type: str | None = None,
    entity_id: str | None = None,
    metadata: dict[str, Any] | None = None,
    source: AuditSource | None = None,
    actor_username: str | None = None,
    actor_full_name: str | None = None,
) -> AuditEvent:
    if action not in _ACTION_SET:
        raise ValueError(f"unknown audit action: {action}")
    actor_id = actor.id if actor is not None else None
    username = _text(actor.username if actor is not None else actor_username, 50)
    full_name = _text(actor.full_name if actor is not None else actor_full_name, 255)
    event = AuditEvent(
        actor_user_id=actor_id,
        actor_username=username,
        actor_full_name=full_name,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id[:64] if entity_id else None,
        audit_metadata=metadata or {},
        source_ip=_text(source.ip if source else None, 64),
        user_agent=_text(source.user_agent if source else None, 512),
    )
    db.add(event)
    return event


def record_login(
    db: Session,
    *,
    username: str,
    success: bool,
    user: User | None = None,
    reason: str | None = None,
    source: AuditSource | None = None,
) -> None:
    action = "auth.login_succeeded" if success else "auth.login_failed"
    metadata: dict[str, Any] = (
        {"outcome": "success"} if success else {"reason": reason or "invalid_credentials"}
    )
    record(
        db,
        actor=user if success else None,
        action=action,
        metadata=metadata,
        source=source,
        actor_username=None if success else username,
    )
    db.commit()


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _date_start(value: date) -> datetime:
    return datetime.combine(value, time.min).astimezone()


def _date_end_exclusive(value: date) -> datetime:
    return datetime.combine(value + timedelta(days=1), time.min).astimezone()


def query_events(
    db: Session,
    *,
    from_date: date | None = None,
    to_date: date | None = None,
    action: str | None = None,
    actor: str | None = None,
    page: int = 1,
    page_size: int = 50,
) -> AuditEventPage:
    if page < 1:
        raise ValidationFailure(
            "page must be at least 1",
            [{"code": "invalid_page", "field": "page"}],
        )
    if page_size < 1 or page_size > 200:
        raise ValidationFailure(
            "page_size must be between 1 and 200",
            [{"code": "invalid_page_size", "field": "page_size"}],
        )
    if action is not None and action not in _ACTION_SET:
        raise ValidationFailure(
            "unknown action",
            [{"code": "unknown_action", "field": "action"}],
        )
    if from_date is not None and to_date is not None and from_date > to_date:
        raise ValidationFailure(
            "from must not be after to",
            [{"code": "invalid_date_range", "field": "from"}],
        )

    statement = select(AuditEvent)
    if from_date is not None:
        statement = statement.where(AuditEvent.occurred_at >= _date_start(from_date))
    if to_date is not None:
        statement = statement.where(AuditEvent.occurred_at < _date_end_exclusive(to_date))
    if action is not None:
        statement = statement.where(AuditEvent.action == action)
    if actor and actor.strip():
        pattern = f"%{_escape_like(actor.strip().lower())}%"
        statement = statement.where(
            or_(
                func.lower(AuditEvent.actor_username).like(pattern, escape="\\"),
                func.lower(AuditEvent.actor_full_name).like(pattern, escape="\\"),
            )
        )

    total = db.execute(select(func.count()).select_from(statement.subquery())).scalar_one()
    events = list(
        db.execute(
            statement.order_by(AuditEvent.occurred_at.desc(), AuditEvent.id.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).scalars()
    )
    pages = math.ceil(total / page_size) if total else 0
    return AuditEventPage(
        items=[to_public(event) for event in events],
        page=page,
        page_size=page_size,
        total=int(total),
        pages=pages,
    )


def to_public(event: AuditEvent) -> AuditEventPublic:
    actor = None
    if any((event.actor_user_id, event.actor_username, event.actor_full_name)):
        actor = AuditActor(
            user_id=event.actor_user_id,
            username=event.actor_username,
            full_name=event.actor_full_name,
        )
    entity = None
    if event.entity_type is not None or event.entity_id is not None:
        entity = AuditEntity(type=event.entity_type, id=event.entity_id)
    return AuditEventPublic(
        id=event.id,
        occurred_at=event.occurred_at,
        actor=actor,
        action=event.action,
        entity=entity,
        metadata=event.audit_metadata or {},
        source=AuditSourcePublic(ip=event.source_ip, user_agent=event.user_agent),
    )
