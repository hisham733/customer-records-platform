from __future__ import annotations

import math
import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..models.customer import Customer
from ..models.owner_history import CustomerOwnerHistory
from ..models.user import User
from ..schemas.errors import ValidationFailure
from .arabic import normalize_arabic, normalize_house_query, normalize_query

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 500


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_owner_history(
    db: Session,
    *,
    q: str | None = None,
    customer_id: uuid.UUID | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
) -> tuple[list[dict], int, int]:
    if page < 1:
        raise ValidationFailure("page must be at least 1", [{"loc": ["query", "page"]}])
    if page_size < 1 or page_size > MAX_PAGE_SIZE:
        raise ValidationFailure(
            f"page_size must be between 1 and {MAX_PAGE_SIZE}",
            [{"loc": ["query", "page_size"]}],
        )

    statement = (
        select(CustomerOwnerHistory, Customer, User.full_name)
        .join(Customer, Customer.id == CustomerOwnerHistory.customer_id)
        .outerjoin(User, User.id == CustomerOwnerHistory.changed_by)
        .where(CustomerOwnerHistory.action != "initial")
    )
    if customer_id is not None:
        statement = statement.where(CustomerOwnerHistory.customer_id == customer_id)
    if q and q.strip():
        normalized = normalize_query(q) or q.strip()
        pattern = f"%{_escape_like(normalized)}%"
        house_pattern = f"%{_escape_like(normalize_house_query(q) or normalized)}%"
        statement = statement.where(
            or_(
                Customer.canonical_house_number.ilike(house_pattern),
                Customer.raw_house_number.ilike(house_pattern),
                Customer.block.ilike(pattern),
                CustomerOwnerHistory.owner_name.ilike(pattern),
                CustomerOwnerHistory.previous_name.ilike(pattern),
            )
        )

    total = int(
        db.scalar(select(func.count()).select_from(statement.subquery())) or 0
    )
    rows = db.execute(
        statement.order_by(
            Customer.block_sort_key,
            Customer.house_number_sort_key,
            CustomerOwnerHistory.changed_at.desc(),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    items = [
        {
            "id": entry.id,
            "customer_id": customer.id,
            "house_number": customer.canonical_house_number,
            "raw_house_number": customer.raw_house_number,
            "block": customer.block,
            "owner_name": entry.owner_name,
            "previous_name": entry.previous_name,
            "action": entry.action,
            "changed_at": entry.changed_at,
            "changed_by_name": changed_by_name,
            "current_owner": customer.full_name,
        }
        for entry, customer, changed_by_name in rows
    ]
    pages = math.ceil(total / page_size) if total else 0
    return items, total, pages


def list_owner_register(
    db: Session,
    *,
    q: str | None = None,
    block: str | None = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
) -> tuple[list[dict], int, int]:
    if page < 1:
        raise ValidationFailure("page must be at least 1", [{"loc": ["query", "page"]}])
    if page_size < 1 or page_size > MAX_PAGE_SIZE:
        raise ValidationFailure(
            f"page_size must be between 1 and {MAX_PAGE_SIZE}",
            [{"loc": ["query", "page_size"]}],
        )

    changed_ids = select(CustomerOwnerHistory.customer_id).where(
        CustomerOwnerHistory.action != "initial"
    )
    statement = select(Customer).where(Customer.id.in_(changed_ids))
    if block and block.strip():
        block_pattern = f"%{_escape_like(normalize_arabic(block))}%"
        statement = statement.where(
            Customer.block_search.like(block_pattern, escape="\\")
        )
    if q and q.strip():
        normalized = normalize_query(q) or q.strip()
        pattern = f"%{_escape_like(normalized)}%"
        house_pattern = f"%{_escape_like(normalize_house_query(q) or normalized)}%"
        matching_ids = select(CustomerOwnerHistory.customer_id).where(
            or_(
                CustomerOwnerHistory.owner_name.ilike(pattern),
                CustomerOwnerHistory.previous_name.ilike(pattern),
            )
        )
        statement = statement.where(
            or_(
                Customer.search_text.like(pattern, escape="\\"),
                Customer.canonical_house_number.ilike(house_pattern),
                Customer.raw_house_number.ilike(house_pattern),
                Customer.id.in_(matching_ids),
            )
        )

    total = int(
        db.scalar(select(func.count()).select_from(statement.subquery())) or 0
    )
    customers = list(
        db.execute(
            statement.order_by(
                Customer.block_sort_key, Customer.house_number_sort_key, Customer.id
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        ).scalars()
    )
    customer_ids = [customer.id for customer in customers]
    entries_by_customer: dict = {}
    if customer_ids:
        entries = db.execute(
            select(CustomerOwnerHistory)
            .where(CustomerOwnerHistory.customer_id.in_(customer_ids))
            .order_by(CustomerOwnerHistory.changed_at)
        ).scalars()
        for entry in entries:
            entries_by_customer.setdefault(entry.customer_id, []).append(entry)

    items: list[dict] = []
    for customer in customers:
        entries = entries_by_customer.get(customer.id, [])
        owners: dict[str, dict] = {}
        for entry in entries:
            for name in (entry.owner_name, entry.previous_name):
                if not name:
                    continue
                info = owners.setdefault(name, {"name": name, "times": 0})
                if name == entry.owner_name and entry.action != "initial":
                    info["times"] += 1
        owners.setdefault(customer.full_name, {"name": customer.full_name, "times": 0})
        owner_list = [
            {
                "name": info["name"],
                "is_current": info["name"] == customer.full_name,
                "times": info["times"],
            }
            for info in owners.values()
        ]
        owner_list.sort(key=lambda owner: owner["name"])
        owner_list.sort(key=lambda owner: not owner["is_current"])
        changes = sum(1 for entry in entries if entry.action != "initial")
        last_changed_at = max(
            (entry.changed_at for entry in entries if entry.action != "initial"),
            default=None,
        )
        items.append(
            {
                "customer_id": customer.id,
                "house_number": customer.canonical_house_number,
                "raw_house_number": customer.raw_house_number,
                "block": customer.block,
                "current_owner": customer.full_name,
                "changes": changes,
                "last_changed_at": last_changed_at,
                "owners": owner_list,
            }
        )

    pages = math.ceil(total / page_size) if total else 0
    return items, total, pages
