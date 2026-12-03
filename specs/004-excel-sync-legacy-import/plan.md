# Implementation Plan: Excel Export, Sync Import & Legacy File Ingestion

**Branch**: `004-excel-sync-legacy-import` | **Date**: 2026-11-23 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-excel-sync-legacy-import/spec.md`

## Summary

Add a one-click `.xlsx` export of all customers with a separate document sheet of permanent links, and
a non-destructive import that matches customers by canonical house number, updates only the fields
provided, never deletes attachments, copies referenced legacy files into managed storage within the
30 MB cap, and records every problem in a tracked job report. Imports run as a single background job
with a persisted status and issue list; the workbook layout, column rules, and path-mapping model are
fixed in contracts so export and import round-trip cleanly.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.x with React 18 (frontend)

**Primary Dependencies**: Existing stack (FastAPI, SQLAlchemy 2, Alembic, psycopg 3, pydantic, React,
Vite, Tailwind, react-router-dom) plus `openpyxl` for workbook read/write. Background work uses the
existing application process (no new service).

**Storage**: PostgreSQL 16 with new `import_jobs` and `import_issues` tables (migration `0005`), the
`attachments.source_type` check extended for `excel_import`, and a new persistent bind mount
`IMPORT_STAGING_ROOT` (`/data/imports`) for uploaded workbooks. Managed documents stay on the existing
attachment mount; the existing backup continues to cover documents and the database.

**Testing**: pytest unit tests for header aliases, path mapping, labels, issue classification, and
workbook writing; contract tests for export/import/job endpoints; integration tests with real `.xlsx`
files and a temporary legacy folder (8,000 rows, mixed issues, 30 MB boundary, traversal, duplicate
rules, non-destructive updates); endpoint tests for permissions; Vitest for the import/export UI;
HTTP acceptance against the Compose stack. LibreOffice/Excel opening is verified manually.

**Target Platform**: Windows 10/11 Pro server on the LAN; desktop browsers; spreadsheet programs on the
office network

**Performance Goals**: Export of 8,000 customers with tens of thousands of document links in under 2
minutes; import in the background so the upload returns immediately; row-by-row streaming reads

**Constraints**: `.xlsx` only, workbook ≤ 50 MB and ≤ 50,000 data rows; 31,457,280 bytes per referenced
file inclusive; one import job at a time; legacy paths confined to the mounted legacy folder; no
import path deletes an attachment; job and issue data survive restart

**Scale/Scope**: ~8,000 customers, tens of thousands of attachments and legacy references; 2 new
tables, 1 new endpoint group, 1 new frontend page, 1 migration, 1 new dependency

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Persistent storage for new data; offline operation; LAN links | PASS — jobs in PostgreSQL, workbooks on a new persistent mount, links use the existing LAN HTTPS address |
| II. House Number Identity & Normalization | Canonical matching, raw preserved, duplicate rules | PASS — import reuses the Phase 2 normalizer and uniqueness; raw values preserved |
| III. Multi-Attachment Integrity & 30 MB Limit | Per-file cap on imported files; multiple attachments | PASS — reuses the Phase 3 file validation and 31,457,280-byte check before copying |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export links; import never deletes attachments; issues instead of aborts | PASS — core of this phase; support defects go to the issue report while rows continue |
| V. Explicit Role & Granular Permission Enforcement | Backend checks on export, import, job, and report access | PASS — `excel.export` and `excel.import` on every route; public links remain file-scoped |
| Scale Readiness (8,000+) | Export/import at target scale | PASS — streaming workbook reads, write-only export, measured export target |
| Predictable Error Handling | Clear, actionable failures and per-row issues | PASS — typed issues, pre-flight workbook validation, job-level errors |
| Backup Discipline | New persistent data documented and covered | PASS — database-backed jobs; workbooks are transient staging; document/DB backup unchanged |

**Gate result**: PASS. No violations.

**Post-design re-check (after Phase 1 artifacts)**: PASS, unchanged. The design keeps workbooks under a
persistent mount, confines legacy reads to the mapped folder, applies the 30 MB and type checks before
any copy, preserves existing attachments, and requires `excel.export`/`excel.import` on every endpoint.

## Project Structure

### Documentation (this feature)

```text
specs/004-excel-sync-legacy-import/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── workbook-format.md
│   ├── http-excel-export.md
│   ├── http-excel-import.md
│   └── error-codes.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── app/
│   ├── excel/
│   │   ├── headers.py          # header aliases and column mapping
│   │   ├── export_workbook.py  # write-only customer + document sheets
│   │   ├── import_workbook.py  # read-only row streaming
│   │   ├── path_mapping.py     # legacy prefix resolution and containment
│   │   └── job_runner.py       # background import execution
│   ├── models/
│   │   ├── import_job.py
│   │   └── import_issue.py
│   ├── schemas/excel.py
│   ├── services/
│   │   ├── excel_export.py
│   │   ├── excel_import.py
│   │   ├── import_jobs.py
│   │   └── attachments.py      # new store_imported_file path
│   ├── api/excel.py            # export, upload, jobs, issues, report
│   └── config.py               # staging root, legacy map, workbook limits
├── alembic/versions/0005_import_jobs.py
└── tests/
    ├── unit/
    │   ├── test_header_mapping.py
    │   ├── test_legacy_path_mapping.py
    │   └── test_import_labels.py
    ├── contract/
    │   └── test_excel_api.py
    └── integration/
        ├── test_excel_export.py
        ├── test_excel_import_rows.py
        ├── test_legacy_ingestion.py
        └── test_import_job_lifecycle.py

frontend/
├── src/
│   ├── pages/ExcelSyncPage.tsx
│   ├── components/
│   │   ├── ImportJobTable.tsx
│   │   ├── ImportIssueList.tsx
│   │   └── ExportButton.tsx
│   └── lib/excel.ts
└── tests/ExcelSyncPage.test.tsx

data/imports/                    # new persistent staging directory (gitignored except .gitkeep)
```

**Structure Decision**: Workbook mechanics live in a dedicated `app/excel/` package so the HTTP layer
only authorizes, queues, and reports. Import execution reuses the Phase 3 attachment storage and file
validation rather than duplicating them. The frontend adds one page reachable from the navigation for
export, upload, and job review.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Background job in the application process with a persisted status | Upload returns immediately for 8,000 rows and files; status survives page reloads | Synchronous request risks timeouts and gives no progress; a separate worker/queue adds a service for a single-office LAN |
| One active import enforced by a partial unique index | Two imports updating the same house numbers can race and double-copy files | Application-only check races; allowing concurrent jobs makes counts and conflicts hard to explain |
| New persistent staging mount for uploaded workbooks | The spec and constitution require import staging to survive restarts; the workbook is needed while the job runs | Keeping workbooks in memory fails restarts; writing into the attachment folder mixes staging with managed documents |
| Legacy prefix map as configuration | The old paths differ per office and must be translated, not guessed | Basename-only lookup could pick the wrong file; dropping absolute paths would lose most references |
| Write-only export into memory | 8,000 rows is manageable and avoids temporary files on the server | Loading the full object model uses much more memory; a temp file adds cleanup work |
