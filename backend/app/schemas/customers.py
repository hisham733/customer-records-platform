from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class CustomerPublic(BaseModel):
    id: uuid.UUID
    canonical_house_number: str
    raw_house_number: str
    house_number_sort_key: str
    full_name: str
    block: str
    phone: str
    location: str
    latitude: float | None
    longitude: float | None
    notes: str | None
    extra_fields: dict[str, Any]
    created_by: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class CustomerCreate(BaseModel):
    raw_house_number: str = Field(min_length=1, max_length=100)
    full_name: str = Field(min_length=1, max_length=255)
    block: str = Field(min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    location: str | None = Field(default=None, max_length=255)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    notes: str | None = None
    extra_fields: dict[str, Any] = Field(default_factory=dict)


class OwnerChangeRequest(BaseModel):
    owner_name: str = Field(min_length=1, max_length=255)


class CustomerUpdate(BaseModel):
    raw_house_number: str | None = Field(default=None, min_length=1, max_length=100)
    full_name: str | None = Field(default=None, min_length=1, max_length=255)
    block: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=20)
    location: str | None = Field(default=None, max_length=255)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    notes: str | None = None
    extra_fields: dict[str, Any] | None = None


def customer_to_public(customer) -> CustomerPublic:
    return CustomerPublic(
        id=customer.id,
        canonical_house_number=customer.canonical_house_number,
        raw_house_number=customer.raw_house_number,
        house_number_sort_key=customer.house_number_sort_key,
        full_name=customer.full_name,
        block=customer.block,
        phone=customer.phone or "",
        location=customer.location or "",
        latitude=customer.latitude,
        longitude=customer.longitude,
        notes=customer.notes,
        extra_fields=customer.extra_fields or {},
        created_by=customer.created_by,
        created_at=customer.created_at,
        updated_at=customer.updated_at,
    )
