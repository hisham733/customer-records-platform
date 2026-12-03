---

description: "Task list for Phase 3 customers, attachments, scanning, and public links"
---

# Tasks: Customer Records, Attachments & Mobile Scanning

**Input**: Design documents from `/specs/003-customers-attachments-scan/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because `plan.md` defines a mandatory test strategy and the constitution requires
verifiable limits and permissions. Tests are written before their implementation.

**Organization**: Tasks are grouped by user story. Setup and Foundational phases carry no story label.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)
- Include exact file paths in descriptions

## Path Conventions

- Backend: `backend/app/`, `backend/tests/`, `backend/alembic/`
- Frontend: `frontend/src/`, `frontend/tests/`
- Acceptance: `tests/acceptance/`
- Docs and routing: `docs/`, `Caddyfile`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies and configuration shared by every story

- [X] T001 Add `python-multipart` to the backend dependencies in `backend/pyproject.toml` for multipart uploads
- [X] T002 [P] Add `pdf-lib` to the frontend dependencies in `frontend/package.json`
- [X] T003 [P] Extend `backend/app/config.py` with `public_base_url` (default derived from `SITE_ADDRESS`) and `upload_chunk_bytes` (default 1 MiB), per research D13
- [X] T004 [P] Add `PUBLIC_BASE_URL` to `.env.example` and pass `PUBLIC_BASE_URL`/`UPLOAD_CHUNK_BYTES` to the backend in `docker-compose.yml`
- [X] T005 Add `/f/*` to the backend route matcher in `Caddyfile` so public attachment links reach the backend

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Attachment schema, validation, storage primitives, and test scaffolding every story needs

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T006 Create `backend/app/models/attachment.py` with the full shape and constraints in data-model.md `attachments.id`, `attachments.customer_id`, `attachments.label`, `attachments.original_filename`, `attachments.stored_path`, `attachments.mime_type`, `attachments.file_size_bytes`, `attachments.public_token`, `attachments.source_type`, `attachments.uploaded_by`, `attachments.created_at`
- [X] T007 Create `backend/alembic/versions/0004_attachments.py` creating the table, `ix_attachments_customer_created`, `ux_attachments_public_token`, `ix_attachments_stored_path`, the cascade FK, and the `file_size_bytes`/`source_type` checks from data-model.md
- [X] T008 [P] Implement the allowlist and magic-byte validation in `backend/app/services/file_types.py` per research D1 for data-model.md `attachments.mime_type` and the allowed-type list
- [X] T009 [P] Implement safe path composition, staging names, and containment checks in `backend/app/services/attachment_paths.py` for data-model.md `attachments.stored_path`
- [X] T010 [P] Create the attachment response schema in `backend/app/schemas/attachments.py` for data-model.md `attachments.id`, `attachments.customer_id`, `attachments.label`, `attachments.original_filename`, `attachments.mime_type`, `attachments.file_size_bytes`, `attachments.source_type`, `attachments.public_token`, `attachments.uploaded_by`, `attachments.created_at`, and the derived `uploaded_by_name` for display
- [X] T011 [P] Add Phase 3 error helpers to `backend/app/schemas/errors.py` per contracts/error-codes.md (validation failures for pages, labels, source type; forbidden naming a permission)
- [X] T012 Implement streaming save, the 31,457,280-byte cap, cleanup on failure, file staging/unlinking, and customer file deletion in `backend/app/services/attachment_storage.py` for data-model.md `attachments.file_size_bytes` and `attachments.stored_path`
- [X] T013 [P] Write `backend/tests/unit/test_file_types.py` for every allowed extension/signature, renamed-file rejection, and empty files (must fail before T008)
- [X] T014 [P] Write `backend/tests/unit/test_attachment_paths.py` for generated names, containment, staging names, and rejection of traversal input (must fail before T009)
- [X] T015 [P] Create `backend/tests/helpers/attachment_data.py` producing valid small PDF/JPEG/PNG/DOCX bytes and invalid/oversized fixtures
- [X] T016 Extend `backend/tests/conftest.py` with a per-test temporary `ATTACHMENT_ROOT` and cleanup so file tests never touch `data/`
- [X] T017 Update `backend/tests/integration/test_migrations.py` to assert `attachments` exists with its unique token index after migration `0004`

**Checkpoint**: Schema, validation, storage, and fixtures are ready.

---

## Phase 3: User Story 1 - Find and Manage Customer Records (Priority: P1) 🎯 MVP

**Goal**: List/search/page customers, open a record, create/edit, and delete with permissions.

**Independent Test**: With 8,000 customers, search by house number, name, and note; page through; create,
edit, and delete with the right permissions.

### Tests for User Story 1

- [X] T018 [P] [US1] Write `backend/tests/contract/test_customers_api.py` for list/search/pagination/detail/create/update/delete and every code in contracts/http-customers.md (must fail before T020–T024)
- [X] T019 [P] [US1] Write `backend/tests/integration/test_customer_search_scale.py` with 8,000 records asserting SC-002 paging accuracy and SC-001 first-page timing

### Implementation for User Story 1

- [X] T020 [US1] Implement list/search/pagination and stable ordering in `backend/app/services/customers.py` for data-model.md `customers.canonical_house_number`, `customers.raw_house_number`, `customers.house_number_sort_key`, `customers.full_name`, `customers.notes`, `customers.extra_fields` per contracts/http-customers.md
- [X] T021 [US1] Create request/response models in `backend/app/schemas/customers.py` per contracts/http-customers.md
- [X] T022 [US1] Implement `GET /api/customers`, `GET /api/customers/{id}`, `POST /api/customers`, and `PATCH /api/customers/{id}` in `backend/app/api/customers.py` behind `require_permission` for each flag
- [X] T023 [US1] Add customer deletion in `backend/app/api/customers.py` and `backend/app/services/customers.py` requiring `customers.delete` plus `attachments.delete` when documents exist, staging and removing files (data-model.md customer deletion transition)
- [X] T024 [US1] Register the customers router in `backend/app/main.py`
- [X] T025 [P] [US1] Implement the customer API client and types in `frontend/src/lib/customers.ts`
- [X] T026 [US1] Build `frontend/src/pages/CustomersPage.tsx` with search, page size, paging, total count, and empty/error states
- [X] T027 [P] [US1] Build `frontend/src/components/CustomerTable.tsx` with natural-order rows, links, and permission-aware actions
- [X] T028 [US1] Build `frontend/src/components/CustomerForm.tsx` for create/edit with duplicate and validation messages
- [X] T029 [US1] Build `frontend/src/pages/CustomerDetailPage.tsx` with customer fields, edit link, and delete confirmation warning about documents
- [X] T030 [US1] Add `/customers` and `/customers/:id` routes in `frontend/src/App.tsx` and a Customers link in `frontend/src/components/AppNav.tsx`
- [X] T031 [P] [US1] Write `frontend/tests/CustomersPage.test.tsx` for search, paging, empty state, and permission-hidden actions

**Checkpoint**: US1 delivers a working customer surface (MVP).

---

## Phase 4: User Story 2 - Attach Documents to a Customer (Priority: P1)

**Goal**: Upload multiple documents with per-file results, list them, open/download, delete, and enforce
the 30 MB cap and permissions.

**Independent Test**: Upload a valid PDF and image, see metadata, open both, delete one, and attempt a
31,457,281-byte file.

### Tests for User Story 2

- [X] T032 [P] [US2] Write `backend/tests/contract/test_attachments_api.py` for list/upload/download/delete, mixed batch results, and permission refusals per contracts/http-attachments.md (must fail before T035–T036)
- [X] T033 [P] [US2] Write `backend/tests/integration/test_upload_limits.py` for the exact 30 MB boundary (31,457,280 accepted, 31,457,281 rejected), empty files, wrong signatures, partial batch success, and a forced database failure after the file is written asserting the stored file is removed and no row exists
- [X] T034 [P] [US2] Write `backend/tests/integration/test_customer_delete_cascade.py` for dual-permission refusal, full file removal, and zero orphans

### Implementation for User Story 2

- [X] T035 [US2] Implement `backend/app/services/attachments.py` for batch storage results, metadata listing, token creation, deletion, and `source_type` handling for data-model.md `attachments.customer_id`, `attachments.label` (≤100 after trim), `attachments.original_filename`, `attachments.file_size_bytes`, `attachments.public_token` (43 URL-safe characters), `attachments.source_type` (`upload`/`camera_scan`), `attachments.uploaded_by`; resolve the uploader display name from `users.full_name`
- [X] T036 [US2] Implement `GET/POST /api/customers/{id}/attachments`, `GET /api/attachments/{id}/download`, and `DELETE /api/attachments/{id}` in `backend/app/api/attachments.py` per contracts/http-attachments.md, including the `attachments.view` gate on listing and the resolved uploader name
- [X] T037 [P] [US2] Implement attachment API calls and types in `frontend/src/lib/attachments.ts`
- [X] T038 [US2] Build `frontend/src/components/UploadDropzone.tsx` with multi-select, per-file results, size/type messages, and progress state
- [X] T039 [US2] Build `frontend/src/components/AttachmentList.tsx` showing metadata, open/download, delete confirmation, and a copy-link action
- [X] T040 [US2] Integrate `AttachmentList` and `UploadDropzone` into `frontend/src/pages/CustomerDetailPage.tsx` only when the session holds `attachments.view`/`attachments.upload`
- [X] T041 [P] [US2] Write `frontend/tests/Attachments.test.tsx` for metadata rendering, hidden section without permission, and per-file rejection messages
- [X] T042 [US2] Write `tests/acceptance/test_attachments_upload.py` exercising a real multipart upload, metadata list, download, and delete against the stack

**Checkpoint**: US1 and US2 both work; documents are stored and retrievable.

---

## Phase 5: User Story 3 - Scan Paper Documents with a Phone into One PDF (Priority: P1)

**Goal**: Capture, crop, enhance, reorder, compile one PDF, enforce the cap, and upload as a camera scan.

**Independent Test**: In the browser, assemble three pages with a crop and enhancement, save, and see one
PDF attached in the reviewed order.

### Tests for User Story 3

- [X] T043 [P] [US3] Write `frontend/tests/crop.test.ts` for crop-rectangle mapping, clamping, and aspect handling per research D11
- [X] T044 [P] [US3] Write `frontend/tests/pdf.test.ts` for page ordering, page count, and size rejection in the PDF assembly helper

### Implementation for User Story 3

- [X] T045 [P] [US3] Implement pure crop geometry in `frontend/src/lib/crop.ts`
- [X] T046 [P] [US3] Implement PDF assembly and the 31,457,280-byte guard in `frontend/src/lib/pdf.ts` with `pdf-lib`
- [X] T047 [US3] Build `frontend/src/components/CropEditor.tsx` with a draggable crop rectangle and corner handles
- [X] T048 [US3] Build `frontend/src/components/ScannerModal.tsx` capture flow using the rear camera, with denied/insecure-origin messages
- [X] T049 [US3] Add review controls to `frontend/src/components/ScannerModal.tsx`: reorder, remove, crop, and enhancement toggle
- [X] T050 [US3] Add save logic to `frontend/src/components/ScannerModal.tsx`: assemble PDF, reject over the cap with guidance, upload with `source_type=camera_scan`
- [X] T051 [US3] Add the Scan action to `frontend/src/pages/CustomerDetailPage.tsx`, shown only with `attachments.upload`
- [X] T052 [P] [US3] Write `frontend/tests/ScannerModal.test.tsx` with a mocked camera and canvas for capture, reorder, remove, and oversized rejection
- [X] T053 [US3] Add `tests/acceptance/test_scan_upload.py` uploading a prebuilt multi-page PDF as `camera_scan`, and document the phone scan steps in `docs/RUNBOOK.md`

**Checkpoint**: A phone can produce and attach a single reviewed PDF.

---

## Phase 6: User Story 4 - Open Attachment Links Directly from a Spreadsheet (Priority: P2)

**Goal**: Unguessable `/f/{token}` links open one file without a session and die when the attachment is
deleted.

**Independent Test**: Open a token in a fresh browser with no cookie; see the file; delete the
attachment; the same URL returns not-found.

### Tests for User Story 4

- [X] T054 [P] [US4] Write `backend/tests/integration/test_public_links.py` for valid inline/download headers, unknown and deleted tokens, and absence of metadata/paths in the response
- [X] T055 [P] [US4] Write `tests/acceptance/test_public_links.py` opening a link without a session through Caddy, re-opening it after `docker compose restart` to prove the token persists, then deleting the attachment and expecting not-found
- [X] T056 [P] [US4] Write `backend/tests/unit/test_public_tokens.py` for 43-character URL-safe tokens, uniqueness, and no derivation from the attachment id

### Implementation for User Story 4

- [X] T057 [US4] Implement `GET /f/{token}` in `backend/app/api/public_files.py` with inline/download disposition, `nosniff`, `no-store`, `no-referrer`, and a terse 404 for data-model.md `attachments.public_token`
- [X] T058 [US4] Register the public files router in `backend/app/main.py` and confirm the Caddy `/f/*` route from T005
- [X] T059 [US4] Add an absolute public-link builder and copy action to `frontend/src/components/AttachmentList.tsx` using the site address
- [X] T060 [US4] Document direct links, token revocation by deletion, and their scope in `docs/RUNBOOK.md`

**Checkpoint**: Public links work from a fresh browser and stop after deletion.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Security of logs, documentation, full verification

- [X] T061 [P] Add a section to `docs/RUNBOOK.md` covering customers, attachments, the scanner, public links, and confirmation that backups include the attachment directory
- [X] T062 Redact or suppress public-token URLs in request logs by updating `backend/entrypoint.sh` and `backend/app/logging_config.py`, with a test asserting a token is not present in log output
- [X] T063 [P] Update `docs/RUNBOOK.md` handover evidence with the Phase 3 SC-001–SC-014 rows
- [X] T064 Run `ruff check` and `pytest` in `backend/`, and `npm run lint`, `npm run test`, and `npm run build` in `frontend/`; fix all failures
- [X] T065 Verify constitution gates: 31,457,280 boundary in server and client paths, allowlist on upload, `/f/*` routed, public responses expose one file only, and no unauthorised customer/attachment action succeeds
- [X] T066 Execute the end-to-end acceptance suite in `tests/acceptance/` on the Compose stack (upload, delete cascade, public link, scan upload) and record results
- [ ] T067 Execute `specs/003-customers-attachments-scan/quickstart.md` on the reference Windows host with a phone, recording SC-001–SC-014
- [X] T068 Confirm backup coverage of `ATTACHMENT_ROOT` and the new table, and restore-drill one attachment in `docs/RUNBOOK.md`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup — blocks every story
- **US1 (Phase 3)**: Depends on Foundational — MVP customer surface
- **US2 (Phase 4)**: Depends on Foundational and US1 (the customer detail page and delete path)
- **US3 (Phase 5)**: Depends on US2 (upload and detail integration) — scanner reuses the upload path
- **US4 (Phase 6)**: Depends on Foundational and US2 (tokens are created on upload)
- **Polish (Phase 7)**: Depends on all delivered stories

### User Story Dependencies

- **US1 (P1)**: Independent after Foundational — MVP
- **US2 (P1)**: Needs US1's detail page and customer API
- **US3 (P1)**: Needs US2's upload path
- **US4 (P2)**: Needs US2's attachments and tokens

### Within Each User Story

- Tests first (they must fail before implementation)
- Services before endpoints; endpoints before UI
- Same-file tasks run sequentially (delete route, detail page, scanner steps)

### Parallel Opportunities

- Setup T002–T004
- Foundational T008–T010, T013–T015 after the model exists
- US1 test T018/T019, T025, T027, T031
- US2 tests T032–T034 and frontend T037/T041
- US3 tests T043/T044 and helpers T045/T046
- US4 tests T054–T056
- Polish T061/T063

---

## Parallel Example: User Story 2

```bash
Task: "Write backend/tests/contract/test_attachments_api.py"
Task: "Write backend/tests/integration/test_upload_limits.py"
Task: "Write backend/tests/integration/test_customer_delete_cascade.py"
```

## Parallel Example: Foundational

```bash
Task: "Implement backend/app/services/file_types.py"
Task: "Implement backend/app/services/attachment_paths.py"
Task: "Create backend/app/schemas/attachments.py"
Task: "Write backend/tests/unit/test_file_types.py"
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Setup T001–T005
2. Foundational T006–T017
3. US1 T018–T031
4. **STOP and VALIDATE**: run the customer contract tests and the search scale test

### Incremental Delivery

1. US1 → customer list/search/edit (MVP)
2. US2 → uploads, listings, downloads, cascade deletion
3. US3 → phone scanning to one PDF
4. US4 → public links for spreadsheets
5. Polish → log safety, evidence, full verification

### Scope Guard

Excel export/import and legacy ingestion remain Phase 4. Do not add export/import endpoints here.

---

## Notes

- `[P]` means different files with no dependency on unfinished tasks
- All constrained fields cite `data-model.md` and the exact entity field in their implementing task
- Never log public tokens, stored paths, passwords, or hashes
- Same-file tasks must run in order (T023 after T022, T040 after T029, T049/T050 after T048)
