from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class DataQualitySummary(BaseModel):
    total_customers: int
    duplicate_groups: int
    duplicate_customers: int
    missing_block_customers: int
    invalid_house_customers: int
    unknown_name_customers: int


class DuplicateMember(BaseModel):
    id: uuid.UUID
    canonical_house_number: str
    raw_house_number: str
    full_name: str
    block: str | None
    attachment_count: int
    updated_at: datetime


class DuplicateGroup(BaseModel):
    group_key: str
    name: str
    block: str
    member_count: int
    members: list[DuplicateMember]


class DuplicatePage(BaseModel):
    items: list[DuplicateGroup]
    page: int
    page_size: int
    total: int
    pages: int


class MissingBlockRecord(BaseModel):
    id: uuid.UUID
    canonical_house_number: str
    raw_house_number: str
    full_name: str
    block: str | None
    attachment_count: int
    updated_at: datetime


class MissingBlockPage(BaseModel):
    items: list[MissingBlockRecord]
    page: int
    page_size: int
    total: int
    pages: int


class InvalidHouseRecord(BaseModel):
    id: uuid.UUID
    canonical_house_number: str
    raw_house_number: str
    full_name: str
    block: str
    attachment_count: int
    updated_at: datetime


class InvalidHousePage(BaseModel):
    items: list[InvalidHouseRecord]
    page: int
    page_size: int
    total: int
    pages: int
