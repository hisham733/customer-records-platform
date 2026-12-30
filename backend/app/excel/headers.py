from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import PurePath

from ..services.arabic import normalize_arabic

_SPACE_RUN = re.compile(r"[\s_]+")
_GENERIC_LABEL = re.compile(r"^(attachment|document)([\s_.\-]*\d+)?$", re.IGNORECASE)

_ALIASES_RAW = {
    "الرقم": "sequence",
    "canonical house number": "canonical",
    "canonical": "canonical",
    "رقم المنزل": "raw",
    "السكن": "raw",
    "رقم السكن": "raw",
    "raw house number": "raw",
    "house number": "raw",
    "house no": "raw",
    "house": "raw",
    "housing": "raw",
    "full name": "name",
    "name": "name",
    "الاسم": "name",
    "الاسم الكامل": "name",
    "المالك": "name",
    "اسم المالك": "name",
    "notes": "notes",
    "note": "notes",
    "remarks": "notes",
    "ملاحظات": "notes",
    "الملاحظات": "notes",
    "block": "block",
    "البلوك": "block",
    "بلوك": "block",
    "الحي": "block",
    "حي": "block",
    "phone": "phone",
    "mobile": "phone",
    "الهاتف": "phone",
    "هاتف": "phone",
    "رقم الهاتف": "phone",
    "جوال": "phone",
    "موبايل": "phone",
    "location": "location",
    "address": "location",
    "الموقع": "location",
    "العنوان": "location",
}

_FIELD_ALIASES = {normalize_arabic(key): value for key, value in _ALIASES_RAW.items()}


class WorkbookHeaderError(ValueError):
    pass


@dataclass
class HeaderMap:
    canonical_index: int | None = None
    raw_index: int | None = None
    name_index: int | None = None
    block_index: int | None = None
    phone_index: int | None = None
    location_index: int | None = None
    notes_index: int | None = None
    extras: list[tuple[int, str]] = field(default_factory=list)
    legacy: list[tuple[int, str]] = field(default_factory=list)
    width: int = 0

    @property
    def has_house_number(self) -> bool:
        return self.canonical_index is not None or self.raw_index is not None


def normalize_header(value) -> str:
    cleaned = str(value or "").replace("_", " ").strip().lower()
    return normalize_arabic(_SPACE_RUN.sub(" ", cleaned))


def is_legacy_header(header: str) -> bool:
    cleaned = normalize_header(header)
    return cleaned.startswith(
        ("attachment", "document", "مرفق", "مستند", "وثيقه", "ملف")
    )


def descriptive_label(header: str, filename: str) -> str:
    cleaned = str(header or "").strip()
    if cleaned and not _GENERIC_LABEL.fullmatch(cleaned):
        return cleaned
    normalised = str(filename or "").replace("\\", "/")
    stem = PurePath(normalised).stem.strip()
    return stem[:100] if stem else "مستند مستورد"


def map_headers(headers: list) -> HeaderMap:
    mapping = HeaderMap(width=len(headers))
    seen: dict[str, int] = {}

    for index, header in enumerate(headers):
        original = str(header or "").strip()
        if not original:
            continue
        normalised = normalize_header(original)
        field_name = _FIELD_ALIASES.get(normalised)
        if field_name is not None:
            if field_name == "sequence":
                continue
            if field_name in seen:
                first = seen[field_name] + 1
                raise WorkbookHeaderError(
                    f"عمود مكرر للحقل {field_name}: الصفوف {first} و{index + 1}"
                )
            seen[field_name] = index
            if field_name == "canonical":
                mapping.canonical_index = index
            elif field_name == "raw":
                mapping.raw_index = index
            elif field_name == "name":
                mapping.name_index = index
            elif field_name == "block":
                mapping.block_index = index
            elif field_name == "phone":
                mapping.phone_index = index
            elif field_name == "location":
                mapping.location_index = index
            else:
                mapping.notes_index = index
            continue

        if is_legacy_header(original):
            mapping.legacy.append((index, original))
        else:
            mapping.extras.append((index, original))

    if not mapping.has_house_number:
        raise WorkbookHeaderError("يلزم وجود عمود لرقم المنزل")
    return mapping


def cell_text(value) -> str:
    if value is None:
        return ""
    return str(value).strip()


def value_at(values, index: int | None) -> str:
    if index is None or values is None or index >= len(values):
        return ""
    return cell_text(values[index])
