# Contract: Excel Import & Job API

**Base URL**: `https://<SITE_ADDRESS>` | **Auth**: session required

## POST `/api/excel/import`

**Permission**: `excel.import` | **Content type**: `multipart/form-data`

Field `file`: one `.xlsx` workbook.

- Pre-flight checks, before a job is created:
  - extension is `.xlsx` and contents start with the ZIP signature, else **422** `not_xlsx`;
  - size ≤ 50 MB, else **422** `workbook_too_large`;
  - the `Customers` sheet contains a usable house-number header, else **422** `missing_columns` with the
    missing columns in `context`.
- If a job is already `queued` or `running`: **409** `import_already_running`.
- **202** creates a `queued` job, stores the workbook, and returns:

```json
{
  "job": {
    "id": "uuid",
    "filename": "customers.xlsx",
    "status": "queued",
    "total_rows": 0,
    "processed_rows": 0,
    "created_count": 0,
    "updated_count": 0,
    "files_ingested_count": 0,
    "issues_count": 0,
    "created_by": "uuid",
    "error_message": null,
    "created_at": "2026-11-23T12:00:00+08:00",
    "started_at": null,
    "finished_at": null
  }
}
```

- **403** `forbidden` with `context.missing_permission = "excel.import"`.
- A malformed workbook that passes the pre-flight but cannot be read completes as a **failed** job with
  `error_message`; it is not a 4xx.

## GET `/api/excel/jobs`

**Permission**: `excel.import` or administrator.

Query: `page` (default 1), `page_size` (default 20, max 100), optional `status`.

- **200** `{"items": [<job>, ...], "page": 1, "page_size": 20, "total": 3, "pages": 1}` ordered newest
  first.
- **422** `validation_error` for an unknown status or bad paging.

## GET `/api/excel/jobs/{id}`

- **200** the job object.
- **404** `not_found`.
- **403** for missing permission.

While `running`, `processed_rows` and `total_rows` give progress; poll this endpoint.

## GET `/api/excel/jobs/{id}/issues`

Query: `page` (default 1), `page_size` (default 50, max 200), optional `type`.

- **200**:

```json
{
  "items": [
    {
      "id": "uuid",
      "row_number": 14,
      "house_number": "43 -- 6",
      "issue_type": "missing_file",
      "value": "C:\\LegacyDocs\\missing.pdf",
      "message": "The referenced file does not exist."
    }
  ],
  "page": 1,
  "page_size": 50,
  "total": 1,
  "pages": 1
}
```

- **404** when the job does not exist; **403** for missing permission.

## GET `/api/excel/jobs/{id}/report.xlsx`

- **200** an `.xlsx` with the same issue rows and counts as the screen:
  columns `Row`, `House Number`, `Type`, `Value`, `Message`.
- **404** for an unknown job; **403** for missing permission.
- Available for completed and failed jobs; a running job returns the issues recorded so far.

## Job statuses

| Status | Meaning |
|---|---|
| `queued` | Accepted, waiting for the background runner |
| `running` | Processing rows; progress fields update |
| `completed` | All rows processed; counts and issues final |
| `failed` | Job-level failure (unreadable workbook, interrupted by restart) with `error_message` |

## Import behaviour (summary)

- Rows are processed in order; one bad row or file never aborts the rest.
- New customers require a name; blank fields on existing customers leave stored values unchanged.
- A repeated canonical house number within the workbook is a `duplicate_row` and is skipped.
- Each valid legacy file is copied, attached with `source_type = excel_import`, and given a label and
  permalink. Duplicate references within the job are reported; references in later jobs copy again.
- Existing documents are never deleted, replaced, or detached.
- The job and its issues are retained after completion and across restarts.
