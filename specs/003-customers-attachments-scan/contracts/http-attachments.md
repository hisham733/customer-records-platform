# Contract: Attachment API

**Base URL**: `https://<SITE_ADDRESS>` | **Auth**: required; permissions per route. Errors use the
Phase 2 envelope.

## Attachment object

```json
{
  "id": "uuid",
  "customer_id": "uuid",
  "label": "Rent receipt",
  "original_filename": "receipt-2026-11.pdf",
  "mime_type": "application/pdf",
  "file_size_bytes": 245678,
  "source_type": "upload",
  "public_token": "3nQ...43chars",
  "public_url": "/f/3nQ...43chars",
  "uploaded_by": "uuid-or-null",
  "uploaded_by_name": "Ali bin Ahmad",
  "created_at": "2026-11-23T12:00:00+08:00"
}
```

`stored_path` is never returned. `public_url` is relative; the UI may prefix the site address.
`uploaded_by_name` is resolved from the user record at read time and is `null` when the uploader was
deleted.

## GET `/api/customers/{id}/attachments`

**Permission**: `attachments.view`

- **200** `{"items": [<attachment>, ...]}` ordered newest first.
- **403** `forbidden` with `context.missing_permission = "attachments.view"` when the caller lacks it;
  no metadata is returned.
- **404** when the customer does not exist.

## POST `/api/customers/{id}/attachments`

**Permission**: `attachments.upload`
**Content type**: `multipart/form-data`

Fields:

| Field | Required | Rules |
|---|---|---|
| `files` | yes | 1–20 parts; each file validated independently |
| `label` | no | Trimmed, ≤ 100 characters; applied to every stored file in the request |

Per-file processing; the request returns **200** with a per-file result even when some files fail:

```json
{
  "stored_count": 1,
  "rejected_count": 1,
  "results": [
    {
      "filename": "receipt.pdf",
      "status": "stored",
      "attachment": { <attachment> }
    },
    {
      "filename": "huge.pdf",
      "status": "rejected",
      "code": "file_too_large",
      "detail": "Files must not exceed 30 MB (31,457,280 bytes). This file is 31,457,281 bytes."
    }
  ]
}
```

Rejection codes: `file_too_large`, `file_type_not_allowed`, `empty_file`, `storage_error`.

- **422** when no `files` part is present or the label is too long.
- **403** `forbidden` for a missing `attachments.upload` (checked before reading files).
- **404** when the customer does not exist.

## GET `/api/attachments/{id}/download`

**Permission**: `attachments.view`

- **200** the file bytes with the stored content type, `X-Content-Type-Options: nosniff`, and
  `Content-Disposition: inline` for PDF/images or `attachment` for office files.
- **404** `not_found`.
- **403** for a missing permission.

## DELETE `/api/attachments/{id}`

**Permission**: `attachments.delete`

- **204**; the row, stored file, and public link are removed.
- **404** `not_found`.
- **403** `forbidden`.

## Limits

| Rule | Value |
|---|---|
| File size | ≤ 31,457,280 bytes inclusive; larger rejected per file |
| Empty file | Rejected |
| Allowed extensions | `.pdf .jpg .jpeg .png .webp .tif .tiff .doc .docx .xls .xlsx` |
| Files per request | 1–20 |
| Label | ≤ 100 characters after trimming |
| Source | `upload` for an ordinary upload; the scanner uses this same route with the form field `source_type=camera_scan` |

## Scan upload

The scanner uses `POST /api/customers/{id}/attachments` with one `files` part and the form field
`source_type=camera_scan`. The server accepts `source_type` only as `upload` or `camera_scan`; any
other value is a 422 validation error. The stored attachment reports `source_type: "camera_scan"`.
