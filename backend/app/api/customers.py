from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from ..auth.dependencies import require_admin_permission, require_permission
from ..database import get_session
from ..models.user import User
from ..schemas.customers import (
    CustomerCreate,
    CustomerUpdate,
    OwnerChangeRequest,
    customer_to_public,
)
from ..schemas.errors import Forbidden
from ..schemas.merge import CustomerMergeRequest, CustomerMergeResult
from ..services import audit
from ..services import customer_merge as customer_merge_service
from ..services import customers as customer_service
from ..services import owners as owner_service
from ..services.permissions import has_permission

router = APIRouter(prefix="/api/customers", tags=["customers"])


@router.get("")
def list_customers(
    q: str | None = None,
    name: str | None = None,
    block: str | None = None,
    house: str | None = None,
    location: str | None = None,
    phone: str | None = None,
    owner: str | None = None,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("customers.view")),
):
    items, total, pages = customer_service.list_customers(
        db,
        q=q,
        name=name,
        block=block,
        house=house,
        location=location,
        phone=phone,
        owner=owner,
        page=page,
        page_size=page_size,
    )
    return {
        "items": [customer_to_public(customer).model_dump(mode="json") for customer in items],
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": pages,
    }


@router.get("/table")
def customers_table(
    q: str | None = None,
    name: str | None = None,
    block: str | None = None,
    house: str | None = None,
    location: str | None = None,
    phone: str | None = None,
    owner: str | None = None,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("customers.view")),
):
    rows, total, pages = customer_service.customers_table(
        db,
        q=q,
        name=name,
        block=block,
        house=house,
        location=location,
        phone=phone,
        owner=owner,
        page=page,
        page_size=page_size,
    )
    return {
        "items": [
            {
                **customer_to_public(customer).model_dump(mode="json"),
                "attachment_count": attachment_count,
            }
            for customer, attachment_count in rows
        ],
        "extra_keys": customer_service.table_extra_keys(db),
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": pages,
    }


@router.get("/owner-history")
def owner_history(
    q: str | None = None,
    customer_id: uuid.UUID | None = None,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("customers.view")),
):
    items, total, pages = owner_service.list_owner_history(
        db, q=q, customer_id=customer_id, page=page, page_size=page_size
    )
    return {
        "items": items,
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": pages,
    }


@router.get("/owners")
def owner_register(
    q: str | None = None,
    block: str | None = None,
    page: int = 1,
    page_size: int = 20,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("customers.view")),
):
    items, total, pages = owner_service.list_owner_register(
        db, q=q, block=block, page=page, page_size=page_size
    )
    return {
        "items": items,
        "page": page,
        "page_size": page_size,
        "total": total,
        "pages": pages,
    }


@router.get("/blocks")
def list_blocks(
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("customers.view")),
):
    return {"blocks": customer_service.list_blocks(db)}


@router.get("/{customer_id}")
def get_customer(
    customer_id: uuid.UUID,
    db: Session = Depends(get_session),
    _user: User = Depends(require_permission("customers.view")),
):
    customer = customer_service.get_customer(db, customer_id)
    return customer_to_public(customer).model_dump(mode="json")


@router.post("", status_code=201)
def create_customer(
    payload: CustomerCreate,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("customers.create")),
):
    customer = customer_service.create_customer(
        db,
        raw_house_number=payload.raw_house_number,
        full_name=payload.full_name,
        block=payload.block,
        phone=payload.phone,
        location=payload.location,
        latitude=payload.latitude,
        longitude=payload.longitude,
        notes=payload.notes,
        extra_fields=payload.extra_fields,
        created_by=user.id,
        audit_actor=user,
        audit_source=audit.source_from_request(request),
    )
    return customer_to_public(customer).model_dump(mode="json")


@router.patch("/{customer_id}")
def update_customer(
    customer_id: uuid.UUID,
    payload: CustomerUpdate,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("customers.edit")),
):
    customer = customer_service.get_customer(db, customer_id)
    supplied = payload.model_dump(exclude_unset=True)
    kwargs = {}
    for key in (
        "raw_house_number",
        "full_name",
        "block",
        "phone",
        "location",
        "latitude",
        "longitude",
        "notes",
        "extra_fields",
    ):
        if key in supplied:
            kwargs[key] = supplied[key]
    customer = customer_service.update_customer(
        db,
        customer,
        audit_actor=user,
        audit_source=audit.source_from_request(request),
        **kwargs,
    )
    return customer_to_public(customer).model_dump(mode="json")


@router.post("/{customer_id}/owner")
def change_owner(
    customer_id: uuid.UUID,
    payload: OwnerChangeRequest,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("customers.edit")),
):
    customer = customer_service.get_customer(db, customer_id)
    customer = customer_service.set_owner(
        db,
        customer,
        owner_name=payload.owner_name,
        audit_actor=user,
        audit_source=audit.source_from_request(request),
    )
    return customer_to_public(customer).model_dump(mode="json")


@router.delete("/{customer_id}", status_code=204)
def delete_customer(
    customer_id: uuid.UUID,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_permission("customers.delete")),
):
    customer = customer_service.get_customer(db, customer_id)
    if customer_service.customer_attachment_count(db, customer.id) > 0:
        if not has_permission(user, "attachments.delete"):
            raise Forbidden("attachments.delete")
    customer_service.delete_customer(
        db,
        customer,
        audit_actor=user,
        audit_source=audit.source_from_request(request),
    )
    return Response(status_code=204)


@router.post("/{target_id}/merge")
def merge_customer(
    target_id: uuid.UUID,
    payload: CustomerMergeRequest,
    request: Request,
    db: Session = Depends(get_session),
    user: User = Depends(require_admin_permission("customers.merge")),
):
    result = customer_merge_service.merge_customer(
        db,
        target_id=target_id,
        source_id=payload.source_id,
        confirmation=payload.confirmation,
        actor=user,
        source=audit.source_from_request(request),
    )
    return CustomerMergeResult(
        target=customer_to_public(result.target),
        source_house_number=result.source_house_number,
        moved_attachments=result.moved_attachments,
        changed_fields=result.changed_fields,
        merged_at=result.target.updated_at,
    ).model_dump(mode="json")
