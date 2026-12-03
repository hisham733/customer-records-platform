# Contract: Merge API

**Feature**: `010-merge-data-quality` | **Date**: 2026-11-26

All payloads are JSON. No endpoint performs automatic/bulk merge. Every mutation requires an explicit
permission and writes one audit event in the same transaction.

## Merge customer

`POST /api/customers/{target_id}/merge`

- Authentication: signed-in administrator.
- Authorization: administrator role + `customers.merge`.
- Request:

```json
{
  "source_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "confirmation": "41-1"
}
```

- `confirmation` must equal the source's `raw_house_number` or `canonical_house_number`; mismatch returns
  `422 confirmation_mismatch`.
- Response `200`:

```json
{
  "target": { "id": "...", "canonical_house_number": "41", "raw_house_number": "41", "full_name": "أحمد", "block": "A", "notes": "...", "attachment_count": 3, "...": "..." },
  "source_house_number": "41-1",
  "moved_attachments": 2,
  "changed_fields": ["notes", "extra_fields", "attachments"],
  "merged_at": "2026-11-26T10:00:00Z"
}
```

- Target keeps house number/name/block. Source notes are appended with the label; extras target-win;
  attachments move; source is hard-deleted.
- The operation locks both customers. `409 merge_conflict` if the source is already gone or locked into
  another merge.
- `404 not_found` for missing source/target; `422 same_customer`; `403 forbidden` without the flag.
- `customer.merged` is written in the same transaction; audit failure rolls back all data.
- No notes or document contents are returned in the audit/response beyond the target's normal public
  fields.

## Merge attachments

`POST /api/customers/{customer_id}/attachments/merge`

- Authentication: signed-in user.
- Authorization: `attachments.merge` **and** `attachments.view` **and** `attachments.upload`.
- Request:

```json
{
  "attachment_ids": ["id-1", "id-2", "id-3"],
  "label": "مستند مدمج"
}
```

- 2–20 unique IDs; every ID must belong to `customer_id`.
- Order is the array order.
- Response `201`:

```json
{
  "attachment": { "id": "...", "customer_id": "...", "label": "مستند مدمج", "original_filename": "merged-20261126-100000.pdf", "mime_type": "application/pdf", "file_size_bytes": 12345, "source_type": "merge", "public_url": "/f/..." },
  "pages": 5,
  "source_ids": ["id-1", "id-2", "id-3"]
}
```

- Accepted source types: PDF, JPG/JPEG, PNG. The output is PDF with `source_type=merge`.
- PDF must be enabled in the active policy; output size must be >0 and <= active limit/30 MB.
- Originals remain unchanged with links intact.
- Errors: `422 too_few_files`, `too_many_files`, `attachment_not_found`, `invalid_pdf`,
  `encrypted_pdf`, `unsupported_type`, `image_unreadable`, `no_pages`, `output_too_large`,
  `pdf_disabled`, `label_too_long`; no partial output.
- `attachment.merged` audit metadata: customer ID, source IDs, output ID, page count, label. No contents.

## Shared behavior

- A failed audit write rejects the merge and rolls back the data change.
- Public `/f/<token>` links for moved/merged originals are unchanged.
- Existing source_type values remain; the new output uses `merge`.
- No `POST /merge-all`, no automatic or scheduled merge, no undo endpoint.
