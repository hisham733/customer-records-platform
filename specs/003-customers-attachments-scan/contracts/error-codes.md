# Contract: Error Codes Added in Phase 3

Phase 2's envelope and codes still apply (`detail`, `code`, `context`). Phase 3 adds:

| HTTP | Code | When | Context |
|---|---|---|---|
| 200 | `file_too_large` | A file in a batch exceeds 31,457,280 bytes; reported per file in `results` | `filename`, `size_bytes` |
| 200 | `file_type_not_allowed` | Extension or signature not in the allowlist; reported per file | `filename`, `allowed` |
| 200 | `empty_file` | Zero-byte file; reported per file | `filename` |
| 200 | `storage_error` | The file could not be stored; reported per file; no row created | `filename` |
| 404 | `not_found` | Customer, attachment, or public token unknown | — |
| 409 | `duplicate_house_number` | Phase 2 behaviour, reused on customer create/edit | `existing_customer_id`, `existing_customer_name` |
| 422 | `validation_error` | No files, label over 100 characters, bad `page`/`page_size`, invalid `source_type`, or invalid customer fields | `errors` |
| 403 | `forbidden` | Missing `customers.*` or `attachments.*` permission; `context.missing_permission` names it | `missing_permission` |

Notes:

- A batch with mixed outcomes returns **200**; the caller must read `results` rather than rely on the
  status code. Only a malformed request (no files, bad label) returns 422.
- Deleting a customer with documents and no `attachments.delete` returns 403 with that permission and
  makes no change.
- Public-link 404 responses are deliberately terse and are not required to use the JSON envelope.
