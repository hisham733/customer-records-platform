# Contract: Customer API

**Base URL**: `https://<SITE_ADDRESS>` | **Auth**: every route requires a session; permissions are
listed per route. Errors use the Phase 2 envelope (`detail`, `code`, `context`).

## Customer object

```json
{
  "id": "uuid",
  "canonical_house_number": "43-6",
  "raw_house_number": "43 -- 6",
  "house_number_sort_key": "A000000000043-000006|43-6",
  "full_name": "Ali bin Ahmad",
  "notes": "Rent due monthly",
  "extra_fields": {"unit": "A"},
  "created_by": "uuid-or-null",
  "created_at": "2026-11-23T12:00:00+08:00",
  "updated_at": "2026-11-23T12:00:00+08:00"
}
```

The detail and list objects never include attachments; those come from the attachment API and require
`attachments.view`.

## GET `/api/customers`

**Permission**: `customers.view`

Query:

| Name | Type | Default | Rules |
|---|---|---|---|
| `q` | string | empty | Case-insensitive substring over raw and canonical house number, full name, and notes |
| `page` | integer | 1 | ≥ 1; a value beyond the last page returns an empty `items` list |
| `page_size` | integer | 50 | 1–200; invalid values return 422 |

Response **200**:

```json
{
  "items": [ <customer>, ... ],
  "page": 1,
  "page_size": 50,
  "total": 8000,
  "pages": 160
}
```

Ordering is natural by house number, stable across pages (`house_number_sort_key`, then `id`).

## GET `/api/customers/{id}`

**Permission**: `customers.view`

- **200** the customer object.
- **404** `not_found`.

## POST `/api/customers`

**Permission**: `customers.create`

Request:

```json
{
  "raw_house_number": "43 -- 6",
  "full_name": "Ali bin Ahmad",
  "notes": "Rent due monthly",
  "extra_fields": {"unit": "A"}
}
```

- `raw_house_number` and `full_name` are required; notes and extra fields are optional.
- The typed house number is stored unchanged; the canonical form is derived (Phase 2 rules).

Responses:
- **201** the created customer object.
- **409** `duplicate_house_number` with `context.existing_customer_id` and
  `context.existing_customer_name`.
- **422** `validation_error` for an empty/hyphen-only house number or blank name.

## PATCH `/api/customers/{id}`

**Permission**: `customers.edit`

Partial body with any of `raw_house_number`, `full_name`, `notes`, `extra_fields`.

- Re-validates and re-normalises the house number when supplied.
- **200** the updated object.
- **404** `not_found`.
- **409** `duplicate_house_number` when the new identity belongs to another customer.
- **422** `validation_error`.

## DELETE `/api/customers/{id}`

**Permission**: `customers.delete`; when the customer has attachments, also `attachments.delete`.

- The UI must warn that documents will be removed; the API performs the cascade after the checks.
- **204** on success; attachment rows and stored files are removed.
- **403** `forbidden` with `context.missing_permission` set to `attachments.delete` when documents
  exist and the caller lacks it; nothing is changed.
- **404** `not_found`.

## Notes

- Search, sort, and page size are independent; the UI must resend all three when paging.
- Invalid `page_size`, `page`, or an unsupported query type returns 422; an empty result set is not an
  error.
- Every response is JSON; file content is served only from the attachment and public-link endpoints.
