from __future__ import annotations

import math
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import and_, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models.attachment import Attachment
from ..models.customer import Customer
from ..models.owner_history import CustomerOwnerHistory
from ..schemas.errors import (
    DuplicateHouseNumber,
    NotFound,
    ValidationFailure,
)
from ..schemas.errors import (
    InvalidPhone as InvalidPhoneError,
)
from . import audit
from .arabic import (
    build_customer_search_text,
    normalize_arabic,
    normalize_house_query,
    normalize_query,
)
from .attachment_paths import resolve_stored_path
from .attachment_storage import restore_file, stage_file, unlink_file
from .blocks import (
    InvalidBlock,
    block_key,
    clean_block,
)
from .blocks import block_sort_key as make_block_sort_key
from .house_number import InvalidHouseNumber, house_number_sort_key, validate_house_number
from .phone import InvalidPhone as PhoneValueError
from .phone import normalize_phone

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 500
TABLE_DEFAULT_PAGE_SIZE = 20
TABLE_MAX_PAGE_SIZE = 500
_UNSET = object()


def record_owner_history(
    db: Session,
    customer: Customer,
    *,
    owner_name: str,
    previous_name: str | None,
    action: str,
    changed_by: uuid.UUID | None = None,
    changed_at: datetime | None = None,
) -> CustomerOwnerHistory:
    entry = CustomerOwnerHistory(
        customer_id=customer.id,
        owner_name=owner_name,
        previous_name=previous_name,
        action=action,
        changed_by=changed_by,
        changed_at=changed_at or datetime.now(UTC),
    )
    db.add(entry)
    return entry


def _has_previous_owner(db: Session, customer_id: uuid.UUID, name: str) -> bool:
    return (
        db.execute(
            select(CustomerOwnerHistory.id)
            .where(
                CustomerOwnerHistory.customer_id == customer_id,
                CustomerOwnerHistory.owner_name == name,
            )
            .limit(1)
        ).first()
        is not None
    )


def _clean_block(value: Any) -> str:
    try:
        return clean_block(value)
    except InvalidBlock as exc:
        raise ValidationFailure(
            str(exc), [{"loc": ["body", "block"], "msg": str(exc)}]
        ) from exc


def _clean_phone(value: Any) -> str:
    try:
        return normalize_phone(value)
    except PhoneValueError as exc:
        raise InvalidPhoneError(str(exc)) from exc


def _clean_location(value: Any) -> str:
    text = str(value or "").strip()
    if len(text) > 255:
        raise ValidationFailure(
            "location must be at most 255 characters",
            [{"loc": ["body", "location"], "msg": "max length 255"}],
        )
    return text


def _clean_coordinates(latitude: Any, longitude: Any) -> tuple[float | None, float | None]:
    if latitude is None and longitude is None:
        return None, None
    if latitude is None or longitude is None:
        raise ValidationFailure(
            "latitude and longitude must be provided together",
            [{"loc": ["body", "latitude"], "msg": "requires longitude"}],
        )
    try:
        cleaned_latitude = float(latitude)
        cleaned_longitude = float(longitude)
    except (TypeError, ValueError) as exc:
        raise ValidationFailure(
            "latitude and longitude must be numbers",
            [{"loc": ["body", "latitude"], "msg": "must be a number"}],
        ) from exc
    if not math.isfinite(cleaned_latitude) or not -90 <= cleaned_latitude <= 90:
        raise ValidationFailure(
            "latitude must be between -90 and 90",
            [{"loc": ["body", "latitude"], "msg": "out of range"}],
        )
    if not math.isfinite(cleaned_longitude) or not -180 <= cleaned_longitude <= 180:
        raise ValidationFailure(
            "longitude must be between -180 and 180",
            [{"loc": ["body", "longitude"], "msg": "out of range"}],
        )
    return cleaned_latitude, cleaned_longitude


def _merge_extra_fields(existing: Any, patch: Any) -> dict:
    merged = dict(existing or {})
    for key, value in (patch or {}).items():
        if value is None:
            continue
        merged[str(key)] = value
    return merged


def _existing_by_block_and_house(
    db: Session, canonical: str, block: str
) -> Customer | None:
    return db.execute(
        select(Customer).where(
            Customer.canonical_house_number == canonical,
            func.lower(func.btrim(Customer.block)) == block_key(block),
        )
    ).scalar_one_or_none()


def _duplicate(customer: Customer) -> DuplicateHouseNumber:
    return DuplicateHouseNumber(str(customer.id), customer.full_name, customer.block)


def create_customer(
    db: Session,
    *,
    raw_house_number: str,
    full_name: str,
    block: str,
    phone: str | None = None,
    location: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
    notes: str | None = None,
    extra_fields: dict[str, Any] | None = None,
    created_by: uuid.UUID | None = None,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> Customer:
    try:
        canonical = validate_house_number(raw_house_number)
    except InvalidHouseNumber as exc:
        raise ValidationFailure(
            str(exc), [{"loc": ["body", "raw_house_number"], "msg": str(exc)}]
        ) from exc

    cleaned_name = (full_name or "").strip()
    if not cleaned_name:
        raise ValidationFailure(
            "full_name must not be blank", [{"loc": ["body", "full_name"], "msg": "required"}]
        )

    cleaned_block = _clean_block(block)
    existing = _existing_by_block_and_house(db, canonical, cleaned_block)
    if existing is not None:
        raise _duplicate(existing)

    extras = dict(extra_fields or {})
    extra_phone = extras.pop("phone", "")
    extra_location = extras.pop("location", "")
    final_phone = _clean_phone(phone if phone is not None else extra_phone)
    final_location = _clean_location(
        location if location is not None else extra_location
    )
    final_latitude, final_longitude = _clean_coordinates(latitude, longitude)

    customer = Customer(
        canonical_house_number=canonical,
        raw_house_number=canonical,
        house_number_sort_key=house_number_sort_key(canonical),
        full_name=cleaned_name,
        block=cleaned_block,
        block_sort_key=make_block_sort_key(cleaned_block),
        phone=final_phone,
        location=final_location,
        latitude=final_latitude,
        longitude=final_longitude,
        notes=notes,
        search_text=build_customer_search_text(
            full_name=cleaned_name,
            block=cleaned_block,
            canonical_house_number=canonical,
            raw_house_number=canonical,
            notes=notes,
            location=final_location,
            phone=final_phone,
        ),
        extra_fields=extras,
        created_by=created_by,
    )
    db.add(customer)
    try:
        db.flush()
        record_owner_history(
            db,
            customer,
            owner_name=cleaned_name,
            previous_name=None,
            action="initial",
            changed_by=created_by,
        )
        if audit_actor is not None:
            audit.record(
                db,
                actor=audit_actor,
                action="customer.created",
                entity_type="customer",
                entity_id=str(customer.id),
                metadata={"house_number": canonical, "full_name": cleaned_name},
                source=audit_source,
            )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        existing = _existing_by_block_and_house(db, canonical, cleaned_block)
        if existing is not None:
            raise _duplicate(existing) from exc
        raise
    db.refresh(customer)
    return customer


def update_customer(
    db: Session,
    customer: Customer,
    *,
    raw_house_number: str | None = None,
    full_name: str | None = None,
    block: Any = _UNSET,
    phone: Any = _UNSET,
    location: Any = _UNSET,
    latitude: Any = _UNSET,
    longitude: Any = _UNSET,
    notes: Any = _UNSET,
    extra_fields: Any = _UNSET,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> Customer:
    customer = db.execute(
        select(Customer).where(Customer.id == customer.id).with_for_update()
    ).scalar_one()
    changed: list[str] = []
    if raw_house_number is not None:
        try:
            canonical = validate_house_number(raw_house_number)
        except InvalidHouseNumber as exc:
            raise ValidationFailure(
                str(exc), [{"loc": ["body", "raw_house_number"], "msg": str(exc)}]
            ) from exc

        existing = _existing_by_block_and_house(db, canonical, customer.block)
        if existing is not None and existing.id != customer.id:
            raise _duplicate(existing)

        changed.append("house_number")
        customer.canonical_house_number = canonical
        customer.raw_house_number = canonical
        customer.house_number_sort_key = house_number_sort_key(canonical)

    if full_name is not None:
        cleaned_name = full_name.strip()
        if not cleaned_name:
            raise ValidationFailure(
                "full_name must not be blank", [{"loc": ["body", "full_name"], "msg": "required"}]
            )
        if cleaned_name != customer.full_name:
            changed.append("full_name")
            previous_name = customer.full_name
            customer.full_name = cleaned_name
            record_owner_history(
                db,
                customer,
                owner_name=cleaned_name,
                previous_name=previous_name,
                action="changed",
                changed_by=audit_actor.id if audit_actor is not None else None,
            )

    if block is not _UNSET:
        cleaned_block = _clean_block(block)
        existing = _existing_by_block_and_house(
            db, customer.canonical_house_number, cleaned_block
        )
        if existing is not None and existing.id != customer.id:
            raise _duplicate(existing)
        customer.block = cleaned_block
        customer.block_sort_key = make_block_sort_key(cleaned_block)
        changed.append("block")
    if notes is not _UNSET:
        customer.notes = notes
        changed.append("notes")

    extra_phone = None
    extra_location = None
    if extra_fields is not _UNSET and extra_fields is not None:
        merged = _merge_extra_fields(customer.extra_fields, extra_fields)
        if "phone" in merged:
            extra_phone = merged.pop("phone")
        if "location" in merged:
            extra_location = merged.pop("location")
        customer.extra_fields = merged
        changed.append("extra_fields")

    if phone is not _UNSET and phone is not None:
        customer.phone = _clean_phone(phone)
        changed.append("phone")
    elif extra_phone is not None:
        customer.phone = _clean_phone(extra_phone)
        changed.append("phone")

    if location is not _UNSET and location is not None:
        customer.location = _clean_location(location)
        changed.append("location")
    elif extra_location is not None:
        customer.location = _clean_location(extra_location)
        changed.append("location")

    if latitude is not _UNSET or longitude is not _UNSET:
        next_latitude = customer.latitude if latitude is _UNSET else latitude
        next_longitude = customer.longitude if longitude is _UNSET else longitude
        cleaned_latitude, cleaned_longitude = _clean_coordinates(
            next_latitude, next_longitude
        )
        if (cleaned_latitude, cleaned_longitude) != (
            customer.latitude,
            customer.longitude,
        ):
            customer.latitude = cleaned_latitude
            customer.longitude = cleaned_longitude
            changed.append("coordinates")

    customer.search_text = build_customer_search_text(
        full_name=customer.full_name,
        block=customer.block,
        canonical_house_number=customer.canonical_house_number,
        raw_house_number=customer.raw_house_number,
        notes=customer.notes,
        location=customer.location,
        phone=customer.phone,
    )
    customer.updated_at = datetime.now(UTC)
    try:
        db.flush()
        if audit_actor is not None and changed:
            audit.record(
                db,
                actor=audit_actor,
                action="customer.updated",
                entity_type="customer",
                entity_id=str(customer.id),
                metadata={
                    "house_number": customer.canonical_house_number,
                    "changed_fields": changed,
                },
                source=audit_source,
            )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        canonical = validate_house_number(raw_house_number or customer.raw_house_number)
        existing = _existing_by_block_and_house(db, canonical, customer.block)
        if existing is not None:
            raise _duplicate(existing) from exc
        raise
    db.refresh(customer)
    return customer


def set_owner(
    db: Session,
    customer: Customer,
    *,
    owner_name: str,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> Customer:
    cleaned = (owner_name or "").strip()
    if not cleaned:
        raise ValidationFailure(
            "owner_name must not be blank",
            [{"loc": ["body", "owner_name"], "msg": "required"}],
        )
    if len(cleaned) > 255:
        raise ValidationFailure(
            "owner_name must be at most 255 characters",
            [{"loc": ["body", "owner_name"], "msg": "max length 255"}],
        )
    if cleaned == customer.full_name:
        raise ValidationFailure(
            "owner name is unchanged",
            [{"loc": ["body", "owner_name"], "msg": "unchanged"}],
        )

    previous_name = customer.full_name
    action = (
        "restored"
        if _has_previous_owner(db, customer.id, cleaned)
        else "changed"
    )
    customer.full_name = cleaned
    customer.search_text = build_customer_search_text(
        full_name=customer.full_name,
        block=customer.block,
        canonical_house_number=customer.canonical_house_number,
        raw_house_number=customer.raw_house_number,
        notes=customer.notes,
        location=customer.location,
        phone=customer.phone,
    )
    customer.updated_at = datetime.now(UTC)
    record_owner_history(
        db,
        customer,
        owner_name=cleaned,
        previous_name=previous_name,
        action=action,
        changed_by=audit_actor.id if audit_actor is not None else None,
    )
    if audit_actor is not None:
        audit.record(
            db,
            actor=audit_actor,
            action="customer.owner_changed",
            entity_type="customer",
            entity_id=str(customer.id),
            metadata={
                "house_number": customer.canonical_house_number,
                "previous_owner": previous_name,
                "new_owner": cleaned,
                "action": action,
            },
            source=audit_source,
        )
    db.commit()
    db.refresh(customer)
    return customer


def _column_filters(
    *,
    name: str | None,
    block: str | None,
    house: str | None,
    location: str | None,
    phone: str | None,
    owner: str | None = None,
) -> list:
    conditions = []
    name_term = (name or owner or "").strip()
    if name_term:
        pattern = f"%{_escape_like(normalize_arabic(name_term))}%"
        conditions.append(Customer.name_search.like(pattern, escape="\\"))
    if block and block.strip():
        pattern = f"%{_escape_like(normalize_arabic(block))}%"
        conditions.append(Customer.block_search.like(pattern, escape="\\"))
    if house and house.strip():
        normalized = normalize_house_query(house)
        if normalized:
            pattern = f"%{_escape_like(normalized)}%"
            conditions.append(
                or_(
                    Customer.canonical_house_number.ilike(pattern, escape="\\"),
                    Customer.raw_house_number.ilike(pattern, escape="\\"),
                )
            )
    if location and location.strip():
        pattern = f"%{_escape_like(normalize_arabic(location))}%"
        conditions.append(Customer.location_search.like(pattern, escape="\\"))
    if phone and phone.strip():
        digits = "".join(ch for ch in phone if ch.isdigit())
        if digits:
            pattern = f"%{_escape_like(digits)}%"
            conditions.append(Customer.phone.like(pattern, escape="\\"))
    return conditions


def customers_table(
    db: Session,
    *,
    q: str | None = None,
    name: str | None = None,
    block: str | None = None,
    house: str | None = None,
    location: str | None = None,
    phone: str | None = None,
    owner: str | None = None,
    page: int = 1,
    page_size: int = TABLE_DEFAULT_PAGE_SIZE,
) -> tuple[list[tuple[Customer, int]], int, int]:
    if page < 1:
        raise ValidationFailure("page must be at least 1", [{"loc": ["query", "page"]}])
    if page_size < 1 or page_size > TABLE_MAX_PAGE_SIZE:
        raise ValidationFailure(
            f"page_size must be between 1 and {TABLE_MAX_PAGE_SIZE}",
            [{"loc": ["query", "page_size"]}],
        )
    statement = select(Customer, func.count(Attachment.id)).outerjoin(
        Attachment, Attachment.customer_id == Customer.id
    )
    count_statement = select(func.count()).select_from(Customer)
    filters = _column_filters(
        name=name, block=block, house=house, location=location, phone=phone, owner=owner
    )
    if filters:
        statement = statement.where(and_(*filters))
        count_statement = count_statement.where(and_(*filters))
    if q and q.strip():
        conditions = _search_conditions(q)
        if conditions:
            statement = statement.where(or_(*conditions))
            count_statement = count_statement.where(or_(*conditions))
    total = int(db.scalar(count_statement) or 0)
    rows = db.execute(
        statement.group_by(Customer.id)
        .order_by(
            Customer.block_sort_key,
            Customer.house_number_sort_key,
            Customer.id,
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    pages = math.ceil(total / page_size) if total else 0
    return [(customer, int(count or 0)) for customer, count in rows], total, pages


def table_extra_keys(db: Session) -> list[str]:
    keys = db.execute(
        select(func.jsonb_object_keys(Customer.extra_fields)).distinct()
    ).scalars()
    return sorted({str(key) for key in keys if key})


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _search_conditions(q: str) -> list:
    normalized = normalize_query(q)
    if not normalized:
        return []
    pattern = f"%{_escape_like(normalized)}%"
    conditions = [Customer.search_text.like(pattern, escape="\\")]
    house_normalized = normalize_house_query(q)
    if house_normalized and house_normalized != normalized:
        house_pattern = f"%{_escape_like(house_normalized)}%"
        conditions.append(
            Customer.canonical_house_number.ilike(house_pattern, escape="\\")
        )
        conditions.append(Customer.raw_house_number.ilike(house_pattern, escape="\\"))
    return conditions


def list_blocks(db: Session) -> list[str]:
    rows = db.execute(
        select(Customer.block, Customer.block_sort_key)
        .distinct()
        .order_by(Customer.block_sort_key)
    ).all()
    return [block for block, _sort_key in rows]


def list_customers(
    db: Session,
    *,
    q: str | None = None,
    name: str | None = None,
    block: str | None = None,
    house: str | None = None,
    location: str | None = None,
    phone: str | None = None,
    owner: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
) -> tuple[list[Customer], int, int]:
    if page < 1:
        raise ValidationFailure("page must be at least 1", [{"loc": ["query", "page"]}])
    if page_size < 1 or page_size > MAX_PAGE_SIZE:
        raise ValidationFailure(
            f"page_size must be between 1 and {MAX_PAGE_SIZE}",
            [{"loc": ["query", "page_size"]}],
        )

    statement = select(Customer)
    filters = _column_filters(
        name=name, block=block, house=house, location=location, phone=phone, owner=owner
    )
    if filters:
        statement = statement.where(and_(*filters))
    if q and q.strip():
        conditions = _search_conditions(q)
        if conditions:
            statement = statement.where(or_(*conditions))

    total = db.execute(select(func.count()).select_from(statement.subquery())).scalar_one()
    items = list(
        db.execute(
            statement.order_by(
                Customer.block_sort_key, Customer.house_number_sort_key, Customer.id
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).scalars()
    )
    pages = math.ceil(total / page_size) if total else 0
    return items, total, pages


def get_customer(db: Session, customer_id) -> Customer:
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise NotFound("Customer not found")
    return customer


def customer_attachment_count(db: Session, customer_id) -> int:
    return int(
        db.execute(
            select(func.count(Attachment.id)).where(Attachment.customer_id == customer_id)
        ).scalar_one()
    )


def delete_customer(
    db: Session,
    customer: Customer,
    *,
    audit_actor=None,
    audit_source: audit.AuditSource | None = None,
) -> None:
    settings = get_settings()
    attachment_count = customer_attachment_count(db, customer.id)
    attachments = list(
        db.execute(select(Attachment).where(Attachment.customer_id == customer.id)).scalars()
    )

    staged: list[tuple] = []
    try:
        for attachment in attachments:
            path = resolve_stored_path(settings.attachment_root, attachment.stored_path)
            if path.exists():
                staged.append((stage_file(path), path))
        db.delete(customer)
        db.flush()
        if audit_actor is not None:
            audit.record(
                db,
                actor=audit_actor,
                action="customer.deleted",
                entity_type="customer",
                entity_id=str(customer.id),
                metadata={
                    "house_number": customer.canonical_house_number,
                    "attachment_count": attachment_count,
                },
                source=audit_source,
            )
        db.commit()
    except Exception:
        db.rollback()
        for staged_path, original in staged:
            restore_file(staged_path, original)
        raise

    for staged_path, _original in staged:
        unlink_file(staged_path)
