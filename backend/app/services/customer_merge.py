from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from ..models.attachment import Attachment
from ..models.customer import Customer
from ..models.owner_history import CustomerOwnerHistory
from ..models.user import User
from ..schemas.errors import MergeConflict, NotFound, ValidationFailure
from . import audit
from .arabic import build_customer_search_text


@dataclass(frozen=True)
class CustomerMergeResult:
    target: Customer
    source_house_number: str
    moved_attachments: int
    changed_fields: list[str]


def _lock_customer(db: Session, customer_id: uuid.UUID) -> Customer | None:
    return db.execute(
        select(Customer).where(Customer.id == customer_id).with_for_update()
    ).scalar_one_or_none()


def merge_customer(
    db: Session,
    *,
    target_id: uuid.UUID,
    source_id: uuid.UUID,
    confirmation: str,
    actor: User,
    source: audit.AuditSource | None = None,
) -> CustomerMergeResult:
    if target_id == source_id:
        raise ValidationFailure(
            "لا يمكن دمج العميل مع نفسه.",
            [{"code": "same_customer", "field": "source_id"}],
        )

    target = _lock_customer(db, target_id)
    if target is None:
        raise NotFound("Customer not found")
    source_customer = _lock_customer(db, source_id)
    if source_customer is None:
        raise MergeConflict("السجل المصدر لم يعد موجوداً؛ ربما دُمج من جلسة أخرى.")

    source_house = source_customer.canonical_house_number
    source_block = (source_customer.block or "").strip()
    expected = {
        f"{source_block}/{source_customer.raw_house_number.strip()}",
        f"{source_block}/{source_customer.canonical_house_number.strip()}",
    }
    if confirmation.strip() not in expected:
        raise ValidationFailure(
            "البلوك أو رقم منزل المصدر غير مطابق للتأكيد.",
            [{"code": "confirmation_mismatch", "field": "confirmation"}],
        )

    attachments = list(
        db.execute(
            select(Attachment).where(Attachment.customer_id == source_customer.id)
        ).scalars()
    )
    changed_fields: list[str] = []
    source_notes = (source_customer.notes or "").strip()
    if source_notes:
        date = datetime.now().astimezone().date().isoformat()
        label = f"— من السجل {source_house} (دمج {date}):"
        current = (target.notes or "").rstrip()
        target.notes = (
            f"{current}\n\n{label}\n{source_notes}" if current else f"{label}\n{source_notes}"
        )
        changed_fields.append("notes")

    source_extra = dict(source_customer.extra_fields or {})
    target_extra = dict(target.extra_fields or {})
    merged_extra = {**source_extra, **target_extra}
    if merged_extra != target_extra:
        target.extra_fields = merged_extra
        changed_fields.append("extra_fields")

    try:
        for attachment in attachments:
            attachment.customer_id = target.id
        if attachments:
            changed_fields.append("attachments")
        target.updated_at = datetime.now(UTC)
        target.search_text = build_customer_search_text(
            full_name=target.full_name,
            block=target.block,
            canonical_house_number=target.canonical_house_number,
            raw_house_number=target.raw_house_number,
            notes=target.notes,
            location=target.location,
            phone=target.phone,
        )
        db.flush()
        audit.record(
            db,
            actor=actor,
            action="customer.merged",
            entity_type="customer",
            entity_id=str(target.id),
            metadata={
                "source_id": str(source_customer.id),
                "target_id": str(target.id),
                "source_house_number": source_house,
                "target_house_number": target.canonical_house_number,
                "attachment_count": len(attachments),
            },
            source=source,
        )
        db.execute(
            update(CustomerOwnerHistory)
            .where(CustomerOwnerHistory.customer_id == source_customer.id)
            .values(customer_id=target.id)
        )
        db.delete(source_customer)
        db.flush()
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(target)
    return CustomerMergeResult(
        target=target,
        source_house_number=source_house,
        moved_attachments=len(attachments),
        changed_fields=changed_fields,
    )
