# Quickstart & Acceptance Guide: Excel Export, Sync Import & Legacy File Ingestion

**Feature**: `004-excel-sync-legacy-import` | **Date**: 2026-11-23

A run/validation guide. Workbook fields are fixed in [`contracts/workbook-format.md`](contracts/workbook-format.md);
tables in [`data-model.md`](data-model.md).

## Prerequisites

- Phase 3 stack running with an administrator and a user holding `excel.export` and/or `excel.import`.
- A populated dataset (at least a few customers with documents; 8,000 for the scale checks).
- The legacy folder mounted at `LEGACY_IMPORT_ROOT` (default `D:\CustomerRecords\legacy-import` on the
  host) containing sample files.
- `.env` additions:

  ```dotenv
  IMPORT_STAGING_ROOT=/data/imports
  LEGACY_PATH_MAP={"C:\\LegacyDocs\\": "", "D:\\Old\\": "archive"}
  MAX_WORKBOOK_BYTES=52428800
  MAX_IMPORT_ROWS=50000
  ```

  and the host folder `D:\CustomerRecords\imports` created for the new mount.

## 1. Export (SC-001, SC-002)

1. Sign in and open **Excel Sync** (or call `GET /api/excel/export`).
2. Download `customers-YYYY-MM-DD_HHMM.xlsx`; open it in a spreadsheet program.
3. Confirm the `Customers` sheet has one row per customer, entered and canonical house numbers, notes,
   additional columns, and a document count.
4. Confirm the `Documents` sheet has one row per document with a link.
5. Click several links from a device on the office network: each opens without sign-in.
6. Scale: export 8,000 customers with documents; the download completes under 2 minutes and the file
   opens without repair.

## 2. Prepare an import workbook

Use an exported workbook or a hand-made sheet. Minimum: a house-number column. Recommended:

| Raw House Number | Full Name | Notes | Attachment Rent Receipt |
|---|---|---|---|
| `43 -- 6` | Ali bin Ahmad | Monthly rent | `C:\LegacyDocs\rent\ali.pdf` |
| `43-6` | | | `C:\LegacyDocs\missing.pdf` |
| `44--6` | Siti | Corner unit | `D:\Old\contract.pdf` |

The last column header starts with `Attachment` and is descriptive, so imported documents get that label.

## 3. Import and watch the job (SC-003, SC-004, SC-013)

1. Upload the workbook. The upload returns immediately with a queued job.
2. On **Excel Sync**, poll the job until completed. Confirm counts: total, created, updated, files
   copied, issues.
3. Open a matched customer: its name/notes are updated only from non-blank cells and its existing
   documents are untouched.
4. Import a row with only the house number and a file for an existing customer; confirm the document is
   added and the name/notes stay unchanged.
5. Import a new row with a blank name; expect an `invalid_row` issue and no customer created.
6. Import two rows with the same house number; expect the first applied and the second reported as
   `duplicate_row`.

## 4. Legacy file ingestion (SC-005…SC-007, SC-010, SC-014)

Prepare files in the legacy folder:

| Reference | Expected |
|---|---|
| `C:\LegacyDocs\rent\ali.pdf` (valid PDF) | Copied, attached, label `Rent Receipt`, permanent link |
| `file:///C:/LegacyDocs/rent/ali.pdf` | Treated as the same path; duplicate within the job is reported |
| `C:\LegacyDocs\missing.pdf` | `missing_file`; customer row still saves |
| `C:\LegacyDocs\..\secret.pdf` | `unsafe_path`; nothing outside the folder is read |
| `C:\Other\file.pdf` | `unmapped_path`; row still saves |
| A directory path | `directory_reference` |
| A `.txt` or renamed executable | `file_type_not_allowed` |
| A zero-byte file | `empty_file` |
| A file of 31,457,280 bytes | Accepted |
| The same file 31,457,281 bytes | `file_too_large`, not copied |

Open a copied document from the customer record and from its public link.

Re-import the same workbook; confirm new copies are attached and earlier ones remain (SC-014).

## 5. Issue report (SC-007, SC-008, SC-015)

1. Open the job; confirm the summary counts.
2. View issues; each shows row number, house number, type, value, and message.
3. Download `report.xlsx`; compare its rows and counts to the screen.
4. Sign in as a user without `excel.import` and request a job or report; expect 403 naming the
   permission.

## 6. Interrupted job and permissions (SC-009, SC-011)

1. Start a larger import and restart the stack while it runs; after startup the job is `failed` with an
   interruption message, and previously saved customers/documents remain.
2. As a user without `excel.export`, request an export: 403, nothing produced.
3. As a user without `excel.import`, attempt an upload: 403, no job created.

## 7. Boundary and invalid-workbook checks

- Upload a non-`.xlsx` file: `not_xlsx`.
- Upload a workbook over 50 MB: `workbook_too_large`.
- Upload a sheet with no house-number header: `missing_columns`, no rows processed.
- Start a second import while one is running: `import_already_running` and the active job id.
- Upload a sheet with more than 50,000 rows: `too_many_rows`.

## 8. Test commands

```powershell
# Backend
docker compose run --rm --no-deps -e TEST_DATABASE_URL=... backend python -m pytest -q
# Frontend
cd frontend; npm run test; npm run lint; npm run build
# Acceptance (stack running)
TEST_DATABASE_URL=... pytest tests/acceptance -q
```

## 9. Handover evidence

Record in `docs/RUNBOOK.md` section 12: export size and time, link spot-checks, import counts for the
8,000-row run, issue counts by type, re-import result, job access check, and results for SC-001 through
SC-016. Confirm the backup still covers documents and the database; the import staging folder is
transient and is not required for restore.
