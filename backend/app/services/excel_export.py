from __future__ import annotations

from collections import defaultdict
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import Settings, get_settings
from ..excel.export_workbook import build_customers_workbook
from ..excel.register_workbook import build_register_workbook
from ..models.attachment import Attachment
from ..models.customer import Customer


def build_export(db: Session, settings: Settings | None = None) -> tuple[bytes, str]:
    settings = settings or get_settings()

    customers = list(
        db.execute(
            select(Customer).order_by(
                Customer.block_sort_key, Customer.house_number_sort_key, Customer.id
            )
        ).scalars()
    )
    attachments = list(
        db.execute(select(Attachment).order_by(Attachment.created_at.desc())).scalars()
    )

    grouped: dict = defaultdict(list)
    for attachment in attachments:
        grouped[attachment.customer_id].append(attachment)

    content = build_customers_workbook(
        customers, grouped, settings.effective_public_base_url
    )
    filename = f"customers-{datetime.now():%Y-%m-%d_%H%M}.xlsx"
    return content, filename


def build_register_export(
    db: Session, columns: str | list[str] | None = None
) -> tuple[bytes, str]:
    customers = list(
        db.execute(
            select(Customer).order_by(
                Customer.block_sort_key, Customer.house_number_sort_key, Customer.id
            )
        ).scalars()
    )
    content = build_register_workbook(customers, columns)
    filename = f"register-{datetime.now():%Y-%m-%d_%H%M}.xlsx"
    return content, filename
