# Research: Excel Export, Sync Import & Legacy File Ingestion

**Feature**: `004-excel-sync-legacy-import` | **Date**: 2026-11-23

All spec clarifications were resolved before planning. These are the Phase 4 decisions and rejected
alternatives.

## D1. Workbook library and read/write modes

**Decision**: Use `openpyxl`. Export writes with `Workbook(write_only=True)`; import reads with
`load_workbook(read_only=True, data_only=True)`.

**Rationale**: Write-only avoids holding thousands of cell objects in memory for the export, and
read-only streams rows for an 8,000-row import. `data_only` reads the last calculated values instead of
formulas, which is what the office expects to import.

**Alternatives considered**: `pandas` (heavy dependency for a plain tabular task and memory-hungry);
`xlsxwriter` (write-only, no reading); LibreOffice conversion (external process and slower).

## D2. Export layout

**Decision**: One workbook with two sheets:

1. **Customers** — one row per customer: `Canonical House Number`, `Raw House Number`, `Full Name`,
   `Notes`, `Document Count`, then one column per additional field key.
2. **Documents** — one row per attachment: `Canonical House Number`, `Raw House Number`, `Label`,
   `File Name`, `Size (bytes)`, `Source`, `Uploaded At`, `Link`.

Links are absolute (`PUBLIC_BASE_URL` + `/f/<token>`), written as real hyperlinks with a hyperlink
style. The workbook is built in memory and returned as a download named
`customers-YYYY-MM-DD_HHMM.xlsx`.

**Rationale**: A separate document sheet keeps the customer row importable and gives every link its own
clickable cell, which satisfies the plan and the constitution's export requirement.

**Alternatives considered**: Multiple attachment columns on the customer row (unbounded and breaks
import); one row per attachment on the customer sheet (duplicates customers on import); links in a
count column (not clickable).

## D3. Import execution and concurrency

**Decision**: The upload endpoint stores the workbook on the staging mount, creates a `queued` job, and
returns **202** with the job. A FastAPI background task runs the job in the application process with its
own database session. A partial unique index allows at most one `queued`/`running` job; a second upload
is refused with `import_already_running`. On application startup, any `queued`/`running` job is marked
`failed` with an interruption message.

**Rationale**: Importing thousands of rows and copying files outlives a comfortable request timeout.
A persisted job gives progress and survives page reloads, while the partial index avoids two jobs
racing on the same customers. Marking stale jobs on startup keeps the status honest after a restart.

**Alternatives considered**: Synchronous request (timeouts, no progress); a separate worker queue
(Celery/Redis) (new infrastructure for one office); allowing concurrent jobs (double copies, confusing
counts).

## D4. Workbook staging

**Decision**: Store each upload at `IMPORT_STAGING_ROOT/<job_id>/workbook.xlsx`, a new persistent bind
mount (`/data/imports`). The folder survives restarts and is not part of the managed attachment store.
The job references it; files are not deleted automatically in this phase.

**Rationale**: The job reads the file after the HTTP request ends, so it must exist on disk. The
constitution requires import staging to be persistent, and keeping it out of `attachments/` avoids
mixing transient uploads with customer documents.

**Alternatives considered**: Memory (lost on error/restart); attachment folder (mixes concerns, upsets
attachment listings); OS temp (lost on restart).

## D5. Header aliases

**Decision**: Normalise headers by trimming, lower-casing, and collapsing spaces/underscores. Accept:

| Meaning | Accepted headers |
|---|---|
| Canonical house number | `canonical house number`, `canonical_house_number`, `canonical` |
| Entered house number | `raw house number`, `raw_house_number`, `house number`, `house_no`, `house` |
| Full name | `full name`, `full_name`, `name` |
| Notes | `notes`, `note`, `remarks` |
| All others | Additional field, keyed by the original trimmed header |

A file must contain an entered or canonical house number column; name is required only for new rows.

**Rationale**: Offices rename columns; accepting common aliases makes the export round-trip and reduces
support. Every unknown column is preserved as an additional field, satisfying FR-013.

**Alternatives considered**: Exact headers only (brittle); positional mapping (unsafe).

## D6. Upsert semantics and blank cells

**Decision**: For each row, derive the canonical house number from the entered value (or normalise the
canonical column when no entered value is present). Match by canonical.

- Existing customer: update the entered house number when provided, and update name, notes, and each
  additional field only when the cell is non-empty. Blank cells leave stored values unchanged.
- New customer: a non-empty name is required; notes and additional fields are taken from non-empty
  cells.
- A house number that normalises to one already seen in this file is a `duplicate_row` and is skipped
  (first occurrence wins).

**Rationale**: Matches the clarifications, enables attachment-only rows, and avoids erasing data with
empty spreadsheet cells.

**Alternatives considered**: Blank clears values (dangerous); full-row replacement (destructive);
last-row-wins (unpredictable).

## D7. Additional fields round-trip

**Decision**: Store every non-empty unknown column under its original trimmed header in
`customers.extra_fields`. Export writes one column per key. Values are strings (or numbers converted to
text) and blanks are omitted.

**Rationale**: Round-trips the office's dynamic columns without a schema migration per column.

**Alternatives considered**: Dropping unknown columns (data loss); a separate table per field (schema
churn).

## D8. Legacy-file columns and system links

**Decision**: A column is a legacy-file column when its header starts with `Attachment` or `Document`
(case-insensitive) after trimming. Each non-empty cell holds one path or `file://` link. A cell that is
a URL on this system's own host with path `/f/...` is ignored as an existing system link.

**Rationale**: Matches the spec assumption and keeps exporting/importing the same workbook safe.

**Alternatives considered**: A fixed `Path` column (loses multiple document types); treating `/f/`
links as files (would duplicate every exported document on re-import).

## D9. Imported document label

**Decision**: Trim the column header. If it matches only `Attachment`/`Document` plus an optional number
or separator, use the file name without its extension. Otherwise use the header.

**Rationale**: A header like `Rent Receipt` is the document type and is more useful than a camera-style
file name; `Attachment 3` is noise and falls back to the file name.

**Alternatives considered**: Always the file name (loses meaning); always the header (generic labels);
a fixed label (useless at scale).

## D10. Legacy path mapping and containment

**Decision**: `LEGACY_PATH_MAP` is a JSON object of old-prefix → subpath under `LEGACY_IMPORT_ROOT`, for
example `{"C:\\LegacyDocs\\": "", "D:\\Old\\": "archive"}`. Matching normalises backslashes to `/`,
lower-cases drive letters, trims spaces, and compares case-insensitively. `file://` links are decoded to
a path first. A relative path resolves under the legacy root. The resolved target must stay inside the
legacy root after symlink resolution; otherwise it is `unsafe_path`. Unmatched absolute paths are
`unmapped_path`.

**Rationale**: Old paths differ per office and are the main source of broken references; an explicit
map is predictable and auditable. Containment prevents reading outside the mounted folder.

**Alternatives considered**: Basename-only lookup (ambiguous files); single hard-coded prefix (inflexible);
trusting the workbook path (traversal).

## D11. File validation and copy

**Decision**: Reuse the Phase 3 file-type allowlist and signature checks plus the inclusive
31,457,280-byte limit. Copy by streaming from the legacy file into managed storage (never move), then
insert an attachment row with `source_type = excel_import`, the computed label, and a fresh public token.
Reuse the existing attachment storage and token code.

**Rationale**: One set of rules for uploads, scans, and imports; no second interpretation of the 30 MB
cap or allowed types.

**Alternatives considered**: A looser import-only rule (violates the constitution); copying then
validating (wastes disk).

## D12. Duplicate references

**Decision**: Within one job, resolve each source path once: the first reference copies, later
references are `duplicate_file` issues. Across jobs, every reference copies again and earlier documents
remain (clarified).

**Rationale**: Prevents a single workbook from multiplying the same file while honouring the decision
that a later import creates a new copy.

**Alternatives considered**: Deduplicating across jobs (rejected by clarification); copying every
within-job repeat (noise).

## D13. Issue taxonomy

**Decision**: Issue types: `invalid_row`, `duplicate_row`, `missing_file`, `unmapped_path`,
`unsafe_path`, `directory_reference`, `file_too_large`, `file_type_not_allowed`, `empty_file`,
`duplicate_file`, `copy_failed`. Each issue stores the row number, house number when known, the
offending value, and a readable message. Row-level issues never abort the job.

**Rationale**: Distinguishes causes so the office can fix the spreadsheet or the folder precisely.

**Alternatives considered**: A single generic "file error" (not actionable).

## D14. Job and report access

**Decision**: Listing jobs, reading a job, its issues, and downloading its report require
`excel.import` or the `admin` role. Reports download as `.xlsx` with columns: Row, House Number, Type,
Value, Message. The screen shows the same rows.

**Rationale**: Matches the clarification, uses the same workbook tooling, and gives the office a file
they can filter.

**Alternatives considered**: CSV (less familiar); initiator-only access (rejected by clarification).

## D15. Export permissions and performance

**Decision**: `GET /api/excel/export` requires `excel.export`, builds the workbook in memory, and
returns it as a download. No pagination or filtering in this phase. Attachment rows are fetched with
the customer join in one query per batch to avoid N+1.

**Rationale**: Meets the two-minute target and keeps one download per export.

**Alternatives considered**: A background export job (unnecessary at this size); a filtered export
(out of scope).

## D16. Workbook safety

**Decision**: Accept only `.xlsx` with a ZIP signature and a 50 MB size limit; read with macros
disabled (`keep_vba=False`) and formulas as values. Limit to 50,000 data rows and reject beyond it with
a clear message. Missing required headers fail before any row or file is processed.

**Rationale**: Bounds memory and processing time and refuses malformed or macro-bearing workbooks.

**Alternatives considered**: Unlimited files (resource risk); enabling macros (unsafe, unnecessary).
