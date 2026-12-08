from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models.attachment import Attachment
from ..models.customer import Customer
from ..schemas.data_quality import (
    DataQualitySummary,
    DuplicateGroup,
    DuplicateMember,
    DuplicatePage,
    InvalidHousePage,
    InvalidHouseRecord,
    MissingBlockPage,
    MissingBlockRecord,
)
from ..schemas.errors import ValidationFailure
from .names import UNKNOWN_CUSTOMER_NAME

DEFAULT_GROUP_PAGE_SIZE = 25
MAX_GROUP_PAGE_SIZE = 100
DEFAULT_MISSING_PAGE_SIZE = 50
MAX_MISSING_PAGE_SIZE = 200
_INVALID_HOUSE = re.compile(r"[^0-9-]")


@dataclass(frozen=True)
class _CustomerQuality:
    customer_id: str
    canonical_house_number: str
    raw_house_number: str
    full_name: str
    block: str | None
    attachment_count: int
    updated_at: datetime
    house_sort_key: str
    block_sort_key: str
    name_key: str
    block_key: str


def _snapshot(db: Session) -> list[_CustomerQuality]:
    statement = (
        select(
            Customer.id,
            Customer.canonical_house_number,
            Customer.raw_house_number,
            Customer.full_name,
            Customer.block,
            Customer.updated_at,
            Customer.house_number_sort_key,
            Customer.block_sort_key,
            Customer.name_search,
            Customer.block_search,
            func.count(Attachment.id).label("attachment_count"),
        )
        .outerjoin(Attachment, Attachment.customer_id == Customer.id)
        .group_by(Customer.id)
    )
    result: list[_CustomerQuality] = []
    for (
        customer_id,
        canonical_house_number,
        raw_house_number,
        full_name,
        block,
        updated_at,
        house_sort_key,
        block_sort_key_value,
        name_search,
        block_search,
        attachment_count,
    ) in db.execute(statement).all():
        result.append(
            _CustomerQuality(
                customer_id=str(customer_id),
                canonical_house_number=canonical_house_number,
                raw_house_number=raw_house_number,
                full_name=full_name,
                block=block,
                attachment_count=int(attachment_count or 0),
                updated_at=updated_at,
                house_sort_key=house_sort_key,
                block_sort_key=block_sort_key_value,
                name_key=name_search,
                block_key=block_search if (block or "").strip() else "",
            )
        )
    return result


def _member(customer: _CustomerQuality) -> DuplicateMember:
    return DuplicateMember(
        id=customer.customer_id,
        canonical_house_number=customer.canonical_house_number,
        raw_house_number=customer.raw_house_number,
        full_name=customer.full_name,
        block=customer.block,
        attachment_count=customer.attachment_count,
        updated_at=customer.updated_at,
    )


def _missing(customer: _CustomerQuality) -> MissingBlockRecord:
    return MissingBlockRecord(
        id=customer.customer_id,
        canonical_house_number=customer.canonical_house_number,
        raw_house_number=customer.raw_house_number,
        full_name=customer.full_name,
        block=customer.block,
        attachment_count=customer.attachment_count,
        updated_at=customer.updated_at,
    )


def _group_key(name_key: str, block_key: str) -> str:
    return hashlib.sha256(f"{name_key}\x1f{block_key}".encode()).hexdigest()[:24]


def _invalid(customer: _CustomerQuality) -> InvalidHouseRecord:
    return InvalidHouseRecord(
        id=customer.customer_id,
        canonical_house_number=customer.canonical_house_number,
        raw_house_number=customer.raw_house_number,
        full_name=customer.full_name,
        block=customer.block or "",
        attachment_count=customer.attachment_count,
        updated_at=customer.updated_at,
    )


def _is_invalid_house(canonical: str) -> bool:
    return _INVALID_HOUSE.search(canonical) is not None


def _validate_page(page: int, page_size: int, maximum: int) -> None:
    if page < 1:
        raise ValidationFailure(
            "page must be at least 1",
            [{"code": "invalid_page", "field": "page"}],
        )
    if page_size < 1 or page_size > maximum:
        raise ValidationFailure(
            f"page_size must be between 1 and {maximum}",
            [{"code": "invalid_page_size", "field": "page_size"}],
        )


def summary(db: Session) -> DataQualitySummary:
    rows = _snapshot(db)
    duplicate_groups = 0
    duplicate_customers = 0
    groups: dict[tuple[str, str], list[_CustomerQuality]] = {}
    missing = 0
    for row in rows:
        if not row.block_key:
            missing += 1
            continue
        if row.full_name.strip() == UNKNOWN_CUSTOMER_NAME:
            continue
        groups.setdefault((row.name_key, row.block_key), []).append(row)
    for members in groups.values():
        if len(members) >= 2:
            duplicate_groups += 1
            duplicate_customers += len(members)
    return DataQualitySummary(
        total_customers=len(rows),
        duplicate_groups=duplicate_groups,
        duplicate_customers=duplicate_customers,
        missing_block_customers=missing,
        invalid_house_customers=sum(
            1 for row in rows if _is_invalid_house(row.canonical_house_number)
        ),
        unknown_name_customers=sum(
            1 for row in rows if row.full_name.strip() == UNKNOWN_CUSTOMER_NAME
        ),
    )


def duplicate_groups(
    db: Session, *, page: int = 1, page_size: int = DEFAULT_GROUP_PAGE_SIZE
) -> DuplicatePage:
    _validate_page(page, page_size, MAX_GROUP_PAGE_SIZE)
    rows = _snapshot(db)
    groups: dict[tuple[str, str], list[_CustomerQuality]] = {}
    for row in rows:
        if not row.block_key:
            continue
        if row.full_name.strip() == UNKNOWN_CUSTOMER_NAME:
            continue
        groups.setdefault((row.name_key, row.block_key), []).append(row)

    candidates: list[tuple[tuple[str, str], list[_CustomerQuality]]] = [
        (key, members) for key, members in groups.items() if len(members) >= 2
    ]
    candidates.sort(
        key=lambda item: (
            min(member.block_sort_key for member in item[1]),
            item[0][0],
            min(member.house_sort_key for member in item[1]),
        )
    )
    total = len(candidates)
    start = (page - 1) * page_size
    page_items = candidates[start : start + page_size]
    items: list[DuplicateGroup] = []
    for key, members in page_items:
        ordered = sorted(members, key=lambda member: (member.house_sort_key, member.full_name))
        representative = ordered[0]
        items.append(
            DuplicateGroup(
                group_key=_group_key(*key),
                name=representative.full_name,
                block=representative.block or "",
                member_count=len(ordered),
                members=[_member(member) for member in ordered],
            )
        )
    pages = math.ceil(total / page_size) if total else 0
    return DuplicatePage(items=items, page=page, page_size=page_size, total=total, pages=pages)


def missing_block(
    db: Session, *, page: int = 1, page_size: int = DEFAULT_MISSING_PAGE_SIZE
) -> MissingBlockPage:
    _validate_page(page, page_size, MAX_MISSING_PAGE_SIZE)
    rows = [row for row in _snapshot(db) if not row.block_key]
    rows.sort(key=lambda row: (row.house_sort_key, row.full_name))
    total = len(rows)
    start = (page - 1) * page_size
    items = [_missing(row) for row in rows[start : start + page_size]]
    pages = math.ceil(total / page_size) if total else 0
    return MissingBlockPage(items=items, page=page, page_size=page_size, total=total, pages=pages)


def invalid_houses(
    db: Session, *, page: int = 1, page_size: int = DEFAULT_MISSING_PAGE_SIZE
) -> InvalidHousePage:
    _validate_page(page, page_size, MAX_MISSING_PAGE_SIZE)
    rows = [
        row for row in _snapshot(db) if _is_invalid_house(row.canonical_house_number)
    ]
    rows.sort(key=lambda row: (row.block_sort_key, row.house_sort_key, row.name_key))
    total = len(rows)
    start = (page - 1) * page_size
    items = [_invalid(row) for row in rows[start : start + page_size]]
    pages = math.ceil(total / page_size) if total else 0
    return InvalidHousePage(
        items=items, page=page, page_size=page_size, total=total, pages=pages
    )
