# Contract: Customer API (Arabic Registry)

**Feature**: `007-arabic-customer-registry` | **Date**: 2026-11-25

The existing customer endpoints and permissions are unchanged except for the new optional `block`
field and the normalized search behavior.

## Endpoints

| Method | Path | Permission | Change |
|---|---|---|---|
| GET | `/api/customers?q=&page=&page_size=` | `customers.view` | `q` now searches name, block, housing and note with Arabic normalization |
| GET | `/api/customers/{id}` | `customers.view` | Response includes `block` |
| POST | `/api/customers` | `customers.create` | Request accepts `block` (optional) |
| PATCH | `/api/customers/{id}` | `customers.edit` | Request accepts `block`; omitted means unchanged |
| DELETE | `/api/customers/{id}` | `customers.delete` | Unchanged; attachments cascade as before |

## Customer payload

```json
{
  "id": "uuid",
  "canonical_house_number": "43-6",
  "raw_house_number": "43 -- 6",
  "house_number_sort_key": "A000000000043-000006|43-6",
  "full_name": "أحمد علي",
  "block": "البلوك 4",
  "notes": "ملاحظة",
  "extra_fields": {},
  "created_by": null,
  "created_at": "2026-11-25T12:00:00Z",
  "updated_at": "2026-11-25T12:00:00Z"
}
```

- `block` is optional, trimmed, at most 100 characters, non-unique and never part of identity.
- The public payload does not include the internal `search_text`.
- `extra_fields` remains available for imported extras; it is not one of the four primary fields.

## Search

`q` is optional. When present it is normalized with the Arabic search rules and matched against the
internal search text built from name, block, canonical house number, raw house number and note.
Results keep the existing natural house-number order and pagination. `page_size` remains 1–200.

## Duplicate rule

A duplicate `canonical_house_number` is rejected regardless of `block`. Response:

```json
{
  "detail": "رقم المنزل مسجل مسبقاً باسم …",
  "code": "duplicate_house_number",
  "context": { "existing_customer_id": "uuid", "existing_customer_name": "…" }
}
```

## Validation and errors

- Missing name or house number → `422 validation_error` with Arabic field messages.
- Invalid house number → Arabic message; the raw value is preserved.
- Block over 100 characters → Arabic message.
- Unknown/duplicate blocks never affect uniqueness.
- Permission refusal, not found, lockout and password errors keep stable `code` values and return
  Arabic `detail` text for user-facing display.
- The frontend maps any remaining known code to Arabic; unknown codes fall back to an Arabic generic
  message. Raw English details are never shown.

## Preserved behavior

The existing attachment routes, scanner upload, public link tokens, import jobs/issues, status and
permissions are unchanged. This contract adds `block` and search behavior only.
