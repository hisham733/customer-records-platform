---

description: "Task list for Phase 4 Excel export, sync import, and legacy file ingestion"
---

# Tasks: Excel Export, Sync Import & Legacy File Ingestion

**Input**: Design documents from `/specs/004-excel-sync-legacy-import/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because `plan.md` defines a mandatory test strategy and the constitution requires
verifiable limits, permissions, and non-destructive behaviour. Tests are written before implementation.

**Organization**: Tasks are grouped by user story. Setup and Foundational phases carry no story label.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)
- Include exact file paths in descriptions

## Path Conventions

- Backend: `backend/app/`, `backend/tests/`, `backend/alembic/`
- Frontend: `frontend/src/`, `frontend/tests/`
- Acceptance: `tests/acceptance/`
- Host data: `data/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, configuration, and the staging mount shared by every story

- [X] T001 Add `openpyxl` to the backend dependencies in `backend/pyproject.toml`
- [X] T002 [P] Extend `backend/app/config.py` with `import_staging_root` (default `/data/imports`), `legacy_path_map` (JSON object parsed and validated; default `{"C:\\LegacyDocs\\": ""}`), `max_workbook_bytes` (default 52,428,800) and `max_import_rows` (default 50,000) per data-model.md `Configuration`
- [X] T003 [P] Add `IMPORT_STAGING_ROOT`, `LEGACY_PATH_MAP`, `MAX_WORKBOOK_BYTES`, and `MAX_IMPORT_ROWS` to `.env.example` with the defaults and an example mapping
- [X] T004 [P] Add the `data/imports/.gitkeep` directory and mount `${DATA_ROOT}/imports:/data/imports` plus the new environment values on the `backend` service in `docker-compose.yml`
- [X] T005 Update `backend/app/config.py` validators so `LEGACY_PATH_MAP` rejects invalid JSON or non-object values and `IMPORT_STAGING_ROOT` is non-blank; extend `backend/app/preflight.py` to fail startup when `IMPORT_STAGING_ROOT` is missing or not writable

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Job schema, workbook helpers, path mapping, and test scaffolding every story needs

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T006 Create `backend/app/models/import_job.py` with the full shape and constraints in data-model.md `import_jobs.id`, `import_jobs.filename`, `import_jobs.stored_path`, `import_jobs.status`, `import_jobs.total_rows`, `import_jobs.processed_rows`, `import_jobs.created_count`, `import_jobs.updated_count`, `import_jobs.files_ingested_count`, `import_jobs.issues_count`, `import_jobs.created_by`, `import_jobs.error_message`, `import_jobs.started_at`, `import_jobs.finished_at`, `import_jobs.created_at`
- [X] T007 [P] Create `backend/app/models/import_issue.py` per data-model.md `import_issues.job_id`, `import_issues.row_number`, `import_issues.house_number`, `import_issues.issue_type`, `import_issues.value`, `import_issues.message`
- [X] T008 Create `backend/alembic/versions/0005_import_jobs.py` creating both tables, `ix_import_jobs_created_at`, `ix_import_issues_job_row`, the `ux_import_jobs_active` partial unique index, the status/type checks, and replacing the `attachments.source_type` check with `upload`/`camera_scan`/`excel_import`
- [X] T009 [P] Extend the `attachments.source_type` check in `backend/app/models/attachment.py` and `VALID_SOURCES` in `backend/app/services/attachments.py` to include `excel_import` for data-model.md `attachments.source_type`
- [X] T010 [P] Create job and issue response models in `backend/app/schemas/excel.py` for the shape in contracts/http-excel-import.md
- [X] T011 [P] Implement header normalisation and aliases in `backend/app/excel/headers.py` per contracts/workbook-format.md and research D5
- [X] T012 [P] Implement `LEGACY_PATH_MAP` resolution, `file://` decoding, Windows separator/drive normalisation, and containment in `backend/app/excel/path_mapping.py` per research D10 and data-model.md `Configuration` `LEGACY_PATH_MAP`
- [X] T013 [P] Write `backend/tests/unit/test_header_mapping.py` for aliases, duplicate headers, unknown columns, and required-column detection (must fail before T011)
- [X] T014 [P] Write `backend/tests/unit/test_legacy_path_mapping.py` for Windows paths, drive case, `file://`, relative paths, unmapped paths, traversal, and encoded traversal (must fail before T012)
- [X] T015 Extend `backend/tests/conftest.py` with temporary `IMPORT_STAGING_ROOT` and `LEGACY_IMPORT_ROOT` fixtures that clean up per test
- [X] T016 Implement job creation, listing, serialization, and status transitions in `backend/app/services/import_jobs.py` for data-model.md `import_jobs.status` (`queued`/`running`/`completed`/`failed`) and the counts
- [X] T017 Mark stale `queued`/`running` jobs as failed on application startup in `backend/app/main.py` and `backend/app/services/import_jobs.py` per research D3
- [X] T018 [P] Add job and issue types plus API calls to `frontend/src/lib/excel.ts`
- [X] T019 [P] Create `backend/tests/helpers/workbook_data.py` building valid and invalid `.xlsx` workbooks for tests (headers, extra columns, duplicate houses, malformed files)
- [X] T020 Update `backend/tests/integration/test_migrations.py` to assert `import_jobs`, `import_issues`, the active-job index, and the extended source check after migration `0005`

**Checkpoint**: Schema, job state, workbook helpers, and path mapping are ready.

---

## Phase 3: User Story 1 - Export Customers and Their Documents to Excel (Priority: P1) 🎯 MVP

**Goal**: One `.xlsx` with a customer sheet and a document sheet of working links.

**Independent Test**: Export, reopen the workbook, and click links from a device on the LAN.

### Tests for User Story 1

- [X] T021 [P] [US1] Write `backend/tests/contract/test_excel_api.py` export cases: content type, filename, permission refusal, and no partial file (must fail before T024–T027)
- [X] T022 [P] [US1] Write `backend/tests/integration/test_excel_export.py` reopening the workbook to assert headers, extra columns, document rows, counts, and hyperlink targets
- [X] T023 [US1] Add an 8,000-customer export timing check to `backend/tests/integration/test_excel_export.py` per SC-001

### Implementation for User Story 1

- [X] T024 [US1] Implement write-only workbook generation in `backend/app/excel/export_workbook.py` for the `Customers` and `Documents` sheets in contracts/workbook-format.md
- [X] T025 [US1] Implement the export query and workbook build in `backend/app/services/excel_export.py` using `PUBLIC_BASE_URL` for absolute links
- [X] T026 [US1] Implement `GET /api/excel/export` in `backend/app/api/excel.py` behind `excel.export`
- [X] T027 [US1] Register the excel router in `backend/app/main.py`
- [X] T028 [P] [US1] Build `frontend/src/components/ExportButton.tsx` with download and error states
- [X] T029 [US1] Build the export section of `frontend/src/pages/ExcelSyncPage.tsx`
- [X] T030 [US1] Add the `/excel` route in `frontend/src/App.tsx` and an Excel Sync link in `frontend/src/components/AppNav.tsx`
- [X] T031 [P] [US1] Write `frontend/tests/ExcelSyncPage.test.tsx` for the export action and permission-hidden state
- [X] T032 [US1] Write `tests/acceptance/test_excel_export.py` downloading a workbook through Caddy and checking a link opens without a session

**Checkpoint**: US1 delivers a usable spreadsheet export (MVP).

---

## Phase 4: User Story 2 - Import and Update Customers from an Excel File (Priority: P1)

**Goal**: Upload a workbook, track the job, upsert rows, preserve documents, and report rows.

### Tests for User Story 2

- [X] T033 [P] [US2] Write `backend/tests/contract/test_excel_import_api.py` for upload pre-flight errors, 202 job creation, single-active refusal, job listing/detail, and permissions (must fail before T035–T038)
- [X] T034 [P] [US2] Write `backend/tests/integration/test_excel_import_rows.py` for inserts, blank-field updates, attachment-only rows, new-row missing name, duplicate rows, Unicode, and extra-field round-trip; assert an existing document remains attached after an update (SC-004); and load an 8,000-row mixed valid/invalid workbook asserting exact created, updated, and issue counts (SC-003, SC-012)
- [X] T035 [P] [US2] Write `backend/tests/integration/test_import_job_lifecycle.py` for one-active-job refusal, progress, completion counts, and stale-job failure on restart

### Implementation for User Story 2

- [X] T036 [US2] Implement read-only row streaming and required-header detection in `backend/app/excel/import_workbook.py` per contracts/workbook-format.md
- [X] T037 [US2] Implement per-row upsert and issue recording in `backend/app/services/excel_import.py` for data-model.md `import_jobs.created_count`, `import_jobs.updated_count`, `import_jobs.processed_rows`, `import_jobs.issues_count` and `import_issues.issue_type` `invalid_row`/`duplicate_row`
- [X] T038 [US2] Implement the background runner in `backend/app/excel/job_runner.py` with its own session, status transitions, and counts for data-model.md `import_jobs.status`
- [X] T039 [US2] Implement `POST /api/excel/import`, `GET /api/excel/jobs`, and `GET /api/excel/jobs/{id}` in `backend/app/api/excel.py` per contracts/http-excel-import.md
- [X] T040 [P] [US2] Build `frontend/src/components/ImportJobTable.tsx` showing status, progress, and counts
- [X] T041 [US2] Add upload and polling to `frontend/src/pages/ExcelSyncPage.tsx`
- [X] T042 [P] [US2] Extend `frontend/tests/ExcelSyncPage.test.tsx` for upload, polling, and job display
- [X] T043 [US2] Write `tests/acceptance/test_excel_import.py` uploading a real workbook through the stack and polling to completion

**Checkpoint**: US1 and US2 both work; rows are synced without touching documents.

---

## Phase 5: User Story 3 - Pull Legacy Local Files into Managed Storage (Priority: P1)

**Goal**: Copy referenced legacy files safely, attach them, label them, and report every problem.

### Tests for User Story 3

- [X] T044 [P] [US3] Write `backend/tests/unit/test_import_labels.py` for descriptive headers, generic `Attachment N`/`Document-N` headers, and file-name fallback
- [X] T045 [P] [US3] Write `backend/tests/integration/test_legacy_ingestion.py` for valid files, `file://`, missing, unmapped, unsafe, directory, wrong type, empty, and duplicate-in-job cases, asserting per-row issues and untouched customer rows; include a system `/f/` cell that is ignored with no issue (FR-014) and a forced copy failure asserting no stored file or attachment row (`copy_failed`, FR-021)
- [X] T046 [US3] Add the 31,457,280 / 31,457,281 boundary cases to `backend/tests/integration/test_legacy_ingestion.py`
- [X] T047 [US3] Add an integration case asserting `source_type = excel_import`, the label rule, and a working public link in `backend/tests/integration/test_legacy_ingestion.py`; then add a second import of the same file asserting a new copy is attached and the first remains (SC-014)

### Implementation for User Story 3

- [X] T048 [US3] Add `store_imported_file` to `backend/app/services/attachments.py` using the Phase 3 storage, validation, token, and label rules for data-model.md `attachments.source_type` `excel_import`
- [X] T049 [US3] Implement legacy resolution, validation, copying, and issue creation in `backend/app/excel/legacy_ingestion.py` per research D9–D13 and data-model.md `import_issues.issue_type` taxonomy
- [X] T050 [US3] Wire attachment columns and in-job duplicate tracking into `backend/app/services/excel_import.py` per contracts/workbook-format.md
- [X] T051 [US3] Ensure non-destructive behaviour and rollback on copy failure in `backend/app/excel/legacy_ingestion.py` and `backend/app/services/excel_import.py`
- [X] T052 [US3] Write `tests/acceptance/test_legacy_ingestion.py` with sample files in the mounted legacy folder and assert copied documents plus issue rows

**Checkpoint**: Legacy files are ingested with precise issues and permanent links.

---

## Phase 6: User Story 4 - Review the Result of an Import (Priority: P2)

**Goal**: Show job summary and issues, allow report download, and enforce access.

### Tests for User Story 4

- [X] T053 [P] [US4] Write `backend/tests/contract/test_import_reports.py` for issue listing/paging, report download, 404s, and `excel.import`/admin access (must fail before T055)
- [X] T054 [P] [US4] Add `backend/tests/integration/test_import_reports_content.py` asserting report rows and counts match the screen data
- [X] T055 [P] [US4] Write `tests/acceptance/test_import_report.py` downloading a job report through Caddy and comparing counts

### Implementation for User Story 4

- [X] T056 [US4] Implement the report workbook writer in `backend/app/excel/report_workbook.py` for the `Row`/`House Number`/`Type`/`Value`/`Message` sheet
- [X] T057 [US4] Implement `GET /api/excel/jobs/{id}/issues` and `GET /api/excel/jobs/{id}/report.xlsx` in `backend/app/api/excel.py` per contracts/http-excel-import.md
- [X] T058 [P] [US4] Build `frontend/src/components/ImportIssueList.tsx` with type and message columns
- [X] T059 [US4] Add job detail, issue list, and report download to `frontend/src/pages/ExcelSyncPage.tsx`
- [X] T060 [P] [US4] Extend `frontend/tests/ExcelSyncPage.test.tsx` for issues, empty reports, and download action

**Checkpoint**: Import results are fully reviewable and permission-scoped.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, safety checks, and full verification

- [X] T061 [P] Add a RUNBOOK section for export, import, legacy path mapping, job review, report download, and the new staging mount in `docs/RUNBOOK.md`
- [X] T062 [P] Note in `docs/RUNBOOK.md` that the import staging folder is transient for restore while jobs/issues live in the database
- [X] T063 Run `ruff check` and `pytest` in `backend/`, and `npm run lint`, `npm run test`, and `npm run build` in `frontend/`; fix all failures
- [X] T064 Verify constitution gates: 31,457,280 boundary on imported files, legacy path containment, `excel_import` source, no import path deletes attachments, and export/import/job permissions
- [X] T065 Execute the end-to-end acceptance suite in `tests/acceptance/` on the Compose stack (export, import, legacy, report) and record results
- [ ] T066 Execute `specs/004-excel-sync-legacy-import/quickstart.md` on the reference Windows host and record SC-001–SC-016
- [X] T067 Confirm backup/restore covers the new job and issue tables and that a document ingested by import opens after restore; record in `docs/RUNBOOK.md`
- [X] T068 Update `docs/RUNBOOK.md` handover evidence with the Phase 4 SC rows and the 8,000-row import counts

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup — blocks every story
- **US1 (Phase 3)**: Depends on Foundational — MVP export
- **US2 (Phase 4)**: Depends on Foundational and US1's router/API shell
- **US3 (Phase 5)**: Depends on US2's row pipeline
- **US4 (Phase 6)**: Depends on US2's jobs and US3's issue recording
- **Polish (Phase 7)**: Depends on all delivered stories

### User Story Dependencies

- **US1 (P1)**: Independent after Foundational — MVP
- **US2 (P1)**: Needs the excel router and page shell from US1
- **US3 (P1)**: Needs US2's row processor
- **US4 (P2)**: Needs US2's jobs and US3's issues

### Within Each User Story

- Tests first (they must fail before implementation)
- Workbook helpers and services before endpoints; endpoints before UI
- Same-file tasks run sequentially (excel API, ExcelSyncPage, legacy ingestion tests)

### Parallel Opportunities

- Setup T002–T004
- Foundational T007, T009–T014, T018–T019
- US1 T021, T022, T028, T031
- US2 T033–T035, T040, T042
- US3 T044, T045
- US4 T053–T055, T058, T060
- Polish T061–T062

---

## Parallel Example: User Story 3

```bash
Task: "Write backend/tests/unit/test_import_labels.py"
Task: "Write the base matrix in backend/tests/integration/test_legacy_ingestion.py (T045)"
# Then sequentially, in the same file:
Task: "Add the 30 MB boundary cases (T046)"
Task: "Add source/label/link and cross-job cases (T047)"
```

## Parallel Example: Foundational

```bash
Task: "Create backend/app/models/import_issue.py"
Task: "Implement backend/app/excel/headers.py"
Task: "Implement backend/app/excel/path_mapping.py"
Task: "Write backend/tests/unit/test_header_mapping.py"
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Setup T001–T005
2. Foundational T006–T020
3. US1 T021–T032
4. **STOP and VALIDATE**: reopen the export and open links from the LAN

### Incremental Delivery

1. US1 → export workbook
2. US2 → non-destructive customer sync with jobs
3. US3 → legacy file ingestion
4. US4 → job summaries, issues, and reports
5. Polish → documentation, evidence, full verification

### Scope Guard

No scheduled imports, CSV, or cloud storage in this phase. Do not remove or rewrite existing
attachments anywhere in import code.

---

## Notes

- `[P]` means different files with no dependency on unfinished tasks
- All constrained fields cite `data-model.md` and the exact entity field in their implementing task
- Tests include the refusal paths because permissions, containment, and non-destructive behaviour are
  this phase's primary risks
- Same-file tasks must run in order (T026/T039/T057 in the excel API, T029/T041/T059 on the page,
  T045–T047 in the legacy test file)
