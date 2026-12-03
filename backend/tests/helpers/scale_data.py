from __future__ import annotations

from dataclasses import dataclass

from app.services.house_number import normalize_house_number


@dataclass(frozen=True)
class GeneratedCustomer:
    raw_house_number: str
    canonical_house_number: str
    full_name: str


def generate_records(count: int = 8000) -> list[GeneratedCustomer]:
    """Generate legacy-shaped, unique house numbers (bases with sub-units)."""
    records: list[GeneratedCustomer] = []
    base = 1
    while len(records) < count:
        variants = [
            (f"  {base}  ", f"{base}"),
            (f"{base} -- 1", f"{base}-1"),
            (f"{base}-2", f"{base}-2"),
            (f"{base} --- 3", f"{base}-3"),
        ]
        for raw, canonical in variants:
            if len(records) >= count:
                break
            assert normalize_house_number(raw) == canonical
            records.append(
                GeneratedCustomer(
                    raw_house_number=raw,
                    canonical_house_number=canonical,
                    full_name=f"Resident {len(records) + 1}",
                )
            )
        base += 1
    return records
