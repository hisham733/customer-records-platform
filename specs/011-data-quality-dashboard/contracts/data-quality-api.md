# Contract: Data Quality API

**Feature**: `011-data-quality-dashboard` | **Date**: 2026-11-26

All endpoints are read-only, JSON, and require the administrator role plus `data_quality.view`.
No POST/PUT/PATCH/DELETE route exists. Viewing creates no audit event.

## Summary

`GET /api/data-quality/summary`

```json
{
  "total_customers": 8000,
  "duplicate_groups": 12,
  "duplicate_customers": 26,
  "missing_block_customers": 340
}
```

- `duplicate_groups` counts groups with >=2 members.
- `duplicate_customers` is the sum of members across those groups.
- `missing_block_customers` counts null/empty/whitespace block.
- Counts must be from the same customer snapshot as the lists.

## Duplicate groups

`GET /api/data-quality/duplicates?page=1&page_size=25`

```json
{
  "items": [
    {
      "group_key": "احمد علي|4",
      "name": "أحمد علي",
      "block": "4",
      "member_count": 2,
      "members": [
        {
          "id": "uuid",
          "canonical_house_number": "43-6",
          "raw_house_number": "43 -- 6",
          "full_name": "أحمد علي",
          "block": "4",
          "attachment_count": 3,
          "updated_at": "2026-11-26T10:00:00Z"
        }
      ]
    }
  ],
  "page": 1,
  "page_size": 25,
  "total": 12,
  "pages": 1
}
```

- Only same normalized name + same normalized block, different houses.
- Blank block never appears here.
- Members ordered by house sort key then name; groups deterministic.
- `total` = duplicate groups, not customers.
- `page_size` default 25, max 100.
- No confidence score, no cross-block/name-only fuzzy group.

## Missing block

`GET /api/data-quality/missing-block?page=1&page_size=50`

```json
{
  "items": [
    {
      "id": "uuid",
      "canonical_house_number": "43-6",
      "raw_house_number": "43 -- 6",
      "full_name": "أحمد علي",
      "block": null,
      "attachment_count": 2,
      "updated_at": "2026-11-26T10:00:00Z"
    }
  ],
  "page": 1,
  "page_size": 50,
  "total": 340,
  "pages": 7
}
```

- Includes null/empty/whitespace block only.
- Sorted by house sort key then name.
- `page_size` default 50, max 200.

## Errors

- `401 not_authenticated` when signed out.
- `403 forbidden` with `missing_permission` for non-administrators/unpermitted users.
- `422 validation_error` for page < 1 or page_size outside bounds.
- Empty result is `200` with an empty `items` array and totals.
- No file contents, notes or confidence data are returned.

## Performance

At 8,000 customers, summary and first page each return in under 2 seconds on the office LAN. The
implementation may compute the snapshot once per request; it must not perform per-customer attachment
queries (N+1).

## Write behavior

- No write endpoint or side effect from these routes.
- No audit event for summary/list/page reads.
- Merging is exclusively the 010 customer merge flow after hand-off.
