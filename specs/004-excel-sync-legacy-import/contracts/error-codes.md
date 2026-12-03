# Contract: Error Codes Added in Phase 4

Phase 2's envelope (`detail`, `code`, `context`) and existing codes still apply. Phase 4 adds:

| HTTP | Code | When | Context |
|---|---|---|---|
| 202 | — | Import accepted and queued | `job` |
| 409 | `import_already_running` | Another import is queued or running | `job_id` of the active job |
| 422 | `not_xlsx` | Upload is not a `.xlsx` workbook | — |
| 422 | `workbook_too_large` | Workbook exceeds 50 MB | `max_bytes` |
| 422 | `missing_columns` | No usable house-number header | `missing` |
| 422 | `too_many_rows` | More than 50,000 data rows | `max_rows` |
| 404 | `not_found` | Unknown job | — |
| 403 | `forbidden` | Missing `excel.export` or `excel.import` | `missing_permission` |

Job-level failures are not HTTP errors: the job ends `failed` with `error_message`.

## Import issue types (inside job reports, not HTTP codes)

`invalid_row`, `duplicate_row`, `missing_file`, `unmapped_path`, `unsafe_path`,
`directory_reference`, `file_too_large`, `file_type_not_allowed`, `empty_file`, `duplicate_file`,
`copy_failed`.

Each issue has a spreadsheet `row_number`, the entered `house_number` when available, the offending
`value`, and a human `message`.

## Permission summary

| Endpoint | Requirement |
|---|---|
| `GET /api/excel/export` | `excel.export` |
| `POST /api/excel/import` | `excel.import` |
| `GET /api/excel/jobs*` | `excel.import` or administrator |
| Job issues and report download | `excel.import` or administrator |
