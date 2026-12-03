from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.models.attachment import Attachment
from app.models.customer import Customer


def add_customer(
    db: Session,
    admin,
    *,
    house: str,
    name: str,
    block: str | None,
    documents: int = 0,
) -> Customer:
    from app.services.house_number import house_number_sort_key, validate_house_number

    canonical = validate_house_number(house)
    customer = Customer(
        canonical_house_number=canonical,
        raw_house_number=house,
        house_number_sort_key=house_number_sort_key(canonical),
        full_name=name,
        block=block,
        created_by=admin.id,
    )
    db.add(customer)
    db.flush()
    for index in range(documents):
        db.add(
            Attachment(
                customer_id=customer.id,
                label=f"Doc {index}",
                original_filename=f"doc-{index}.pdf",
                stored_path=f"{customer.id}/{uuid.uuid4()}.pdf",
                mime_type="application/pdf",
                file_size_bytes=100,
                public_token=f"{uuid.uuid4().hex}{uuid.uuid4().hex}"[:43],
                source_type="upload",
                uploaded_by=admin.id,
            )
        )
    db.commit()
    db.refresh(customer)
    return customer


def add_many_customers(db: Session, admin, count: int = 8000) -> None:
    from app.services.house_number import house_number_sort_key

    for start in range(0, count, 1000):
        batch = [
            Customer(
                canonical_house_number=str(number),
                raw_house_number=str(number),
                house_number_sort_key=house_number_sort_key(str(number)),
                full_name=f"ساكن {number}",
                block="البلوك 4",
                created_by=admin.id,
            )
            for number in range(start + 1, min(start + 1000, count) + 1)
        ]
        db.add_all(batch)
        db.commit()
