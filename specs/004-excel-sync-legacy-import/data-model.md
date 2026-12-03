# Data Model: Excel Export, Sync Import & Legacy File Ingestion

**Feature**: `004-excel-sync-legacy-import` | **Date**: 2026-11-23

Phase 4 adds two tables, extends one check constraint, and adds one persistent staging area. Customers
and attachments otherwise keep their Phase 2/3 shapes.

## Migration `0005_import_jobs`

Creates `import_jobs` and `import_issues`, adds the partial unique index that allows one active job,
and replaces the `attachments.source_type` check with one that also allows `excel_import`. Downgrade
removes the new tables and restores the two-value check; existing `excel_import` rows would violate the
old check, so downgrade first rewrites them to `upload` and the runbook notes the loss of source detail.

## Table: `import_jobs`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` | Also the staging folder name |
| `filename` | `VARCHAR(255)` | NOT NULL | Original workbook name |
| `stored_path` | `TEXT` | NOT NULL, unique | `<id>/workbook.xlsx` under `IMPORT_STAGING_ROOT` |
| `status` | `VARCHAR(20)` | NOT NULL, default `queued`, check in (`queued`, `running`, `completed`, `failed`) | |
| `total_rows` | `INTEGER` | NOT NULL, default 0, check ≥ 0 | Data rows found |
| `processed_rows` | `INTEGER` | NOT NULL, default 0, check ≥ 0 | Progress |
| `created_count` | `INTEGER` | NOT NULL, default 0, check ≥ 0 | New customers |
| `updated_count` | `INTEGER` | NOT NULL, default 0, check ≥ 0 | Existing customers touched |
| `files_ingested_count` | `INTEGER` | NOT NULL, default 0, check ≥ 0 | Copied legacy files |
| `issues_count` | `INTEGER` | NOT NULL, default 0, check ≥ 0 | Issue rows |
| `created_by` | `UUID` | FK `users.id` ON DELETE SET NULL | Initiator |
| `error_message` | `TEXT` | NULL | Job-level failure reason |
| `started_at` | `TIMESTAMPTZ` | NULL | Set when running |
| `finished_at` | `TIMESTAMPTZ` | NULL | Set on completed/failed |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

Indexes and rules:

- `ix_import_jobs_created_at` on `(created_at desc)` for the job list.
- `ux_import_jobs_active` unique partial index on `((1)) WHERE status IN ('queued','running')` —
  enforces one active import.
- `processed_rows ≤ total_rows`.
- Status transitions: `queued → running → completed | failed`; startup marks `queued`/`running` as
  `failed` with an interruption message.

## Table: `import_issues`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` | |
| `job_id` | `UUID` | NOT NULL, FK `import_jobs.id` ON DELETE CASCADE | |
| `row_number` | `INTEGER` | NOT NULL, check ≥ 1 | Spreadsheet row (header is 1) |
| `house_number` | `VARCHAR(100)` | NULL | Entered value when the row had one |
| `issue_type` | `VARCHAR(40)` | NOT NULL, check in the taxonomy below | |
| `value` | `TEXT` | NULL | Offending path or cell value |
| `message` | `TEXT` | NOT NULL | Human explanation |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

Index: `ix_import_issues_job_row` on `(job_id, row_number)`.

## Issue taxonomy

| Type | Meaning |
|---|---|
| `invalid_row` | Missing or unusable house number; new row without a name |
| `duplicate_row` | Canonical house number already seen earlier in the same workbook |
| `missing_file` | Mapped path does not exist |
| `unmapped_path` | Absolute path matched no configured prefix |
| `unsafe_path` | Resolved path leaves the legacy folder, or traversal/encoding is refused |
| `directory_reference` | The path is a directory, not a file |
| `file_too_large` | File exceeds 31,457,280 bytes |
| `file_type_not_allowed` | Extension or signature outside the Phase 3 allowlist |
| `empty_file` | Zero-byte file |
| `duplicate_file` | Same source path referenced again within one job |
| `copy_failed` | Storage or database failure while copying this file |

## Extended enum: `attachments.source_type`

Allowed values become `upload`, `camera_scan`, `excel_import`. The import writes `excel_import`. All
other attachment rules (label ≤ 100, original filename, size ≤ 31,457,280, unique stored path, unique
public token) are unchanged.

## Configuration

| Key | Default | Rules |
|---|---|---|
| `IMPORT_STAGING_ROOT` | `/data/imports` | Persistent bind mount; must exist and be writable |
| `LEGACY_IMPORT_ROOT` | `/data/legacy-import` | Existing read-only mount (Phase 1) |
| `LEGACY_PATH_MAP` | `{"C:\\LegacyDocs\\": ""}` | JSON object old-prefix → subpath inside the legacy root |
| `MAX_WORKBOOK_BYTES` | `52428800` (50 MB) | Uploaded workbook limit |
| `MAX_IMPORT_ROWS` | `50000` | Data-row limit; beyond is refused before processing |
| `PUBLIC_BASE_URL` | Phase 3 value | Used to build export links |

## Workbook mapping (summary; full contract in `contracts/workbook-format.md`)

| Customer field | Customers sheet header | Import aliases |
|---|---|---|
| Canonical | `Canonical House Number` | `canonical house number`, `canonical_house_number`, `canonical` |
| Entered | `Raw House Number` | `raw house number`, `raw_house_number`, `house number`, `house_no`, `house` |
| Name | `Full Name` | `full name`, `full_name`, `name` |
| Notes | `Notes` | `notes`, `note`, `remarks` |
| Additional | key | the original trimmed header |
| Count | `Document Count` | ignored on import |

The Documents sheet is export-only; importing a document sheet is not supported. An exported workbook
re-imported only reads the Customers sheet, and its `/f/` links are ignored.

## Relationships

```mermaid
erDiagram
    USERS ||--o{ IMPORT_JOBS : "initiates"
    IMPORT_JOBS ||--o{ IMPORT_ISSUES : "has"
    CUSTOMERS ||--o{ ATTACHMENTS : "has"
    ATTACHMENTS {
        uuid id PK
        uuid customer_id FK
        varchar source_type
        varchar original_filename
        varchar label
        bigint file_size_bytes
        varchar public_token UK
    }
    IMPORT_JOBS {
        uuid id PK
        varchar filename
        varchar status
        integer total_rows
        integer processed_rows
        integer created_count
        integer updated_count
        integer files_ingested_count
        integer issues_count
        uuid created_by FK
    }
    IMPORT_ISSUES {
        uuid id PK
        uuid job_id FK
        integer row_number
        varchar house_number
        varchar issue_type
        text value
        text message
    }
```

## Mapping from spec entities

| Spec entity | Realization |
|---|---|
| Export Workbook | Generated file from `app/excel/export_workbook.py`; not persisted |
| Import Job | `import_jobs` row plus the staged workbook |
| Import Issue | `import_issues` row |
| Legacy Path Mapping | `LEGACY_PATH_MAP` configuration applied by `app/excel/path_mapping.py` |
| Imported Document | `attachments` row with `source_type = excel_import` |
