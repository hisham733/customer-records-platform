---
description: "Task list for Merge & Data Quality"
---

# Tasks: Merge & Data Quality

**Input**: Design documents from `/specs/010-merge-data-quality/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because the plan and spec require transactional, policy, permission and browser
validation for these destructive/user-facing merge operations.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested
independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Which user story this task belongs to (US1–US3)
- Every task includes the exact file path or design document it acts on

## Path Conventions

- Backend: `backend/app/`, `backend/alembic/`, `backend/tests/`
- Frontend: `frontend/src/`, `frontend/tests/`, `frontend/e2e/`
- Documentation: `docs/`, `specs/010-merge-data-quality/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: New merge libraries, permission flags and test fixtures.

- [x] T001 [P] Add `pypdf` and `Pillow` to `backend/pyproject.toml`, install them in the backend test environment, and confirm the Docker build can install them.
- [x] T002 [P] Add `customers.merge` and `attachments.merge` to `backend/app/services/permissions.py`, add `attachments.merge` to the frontend permission labels, and add `backend/tests/unit/test_permissions_merge.py` covering validation, admin implicit access and separation.
- [x] T003 [P] Add generated PDF/JPG/PNG/encrypted fixtures and shared merge factories in `backend/tests/helpers/merge_data.py`; add merge mocks to `frontend/tests/helpers.tsx`.

**Checkpoint**: Dependencies, permissions and merge fixtures are ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema/source type, merge payloads, audit actions, PDF engine and frontend client shared by
the stories.

**⚠️ CRITICAL**: Complete this phase before starting any user story.

- [x] T004 [P] Create `backend/alembic/versions/0010_attachment_merge_type.py` and update `backend/app/models/attachment.py` for `data-model.md` `Existing Attachment changes.source_type` to allow `merge` while preserving `Existing Attachment changes.id`, `Existing Attachment changes.public_token`, `Existing Attachment changes.stored_path` and `Existing Attachment changes.file_size_bytes`; make downgrade refuse if merge rows exist.
- [x] T005 [P] Create `backend/app/schemas/merge.py` for the customer/attachment merge requests and results in `contracts/merge-api.md`, including confirmation, source IDs, label, target result and page count.
- [x] T006 [P] Add `customer.merged` and `attachment.merged` to `backend/app/services/audit.py` and update `backend/tests/unit/test_audit_actions.py` for the new action catalog.
- [x] T007 Create `backend/app/services/pdf_merge.py` for `data-model.md` `Attachment Merge Operation.accepted source types`, `Attachment Merge Operation.sources`, `Attachment Merge Operation.output`, `Attachment Merge Operation.output size` and `Attachment Merge Operation.output file name`; copy PDF pages with pypdf, render JPG/PNG with Pillow, preserve order, apply orientation/margins and raise typed merge errors.
- [x] T008 [P] Create `frontend/src/lib/merge.ts` and update `frontend/src/lib/attachments.ts` for merge requests/results and the `merge` source type labels used by both stories.

**Checkpoint**: Source type, payloads, audit actions, PDF engine and frontend client are ready.

---

## Phase 3: User Story 1 - Administrator merges a duplicate customer (Priority: P1) 🎯 MVP

**Goal**: An administrator merges one source customer into a target with preview, typed confirmation,
target identity retained, notes appended, extras target-wins, attachments moved and source deleted.

**Independent Test**: Follow `quickstart.md` §1–§3: merge two test customers and verify target fields,
notes, extras, attachment counts, public links, source deletion, audit, permission and rollback.

### Tests for User Story 1

- [x] T009 [P] [US1] Add unit tests in `backend/tests/unit/test_customer_merge.py` for `data-model.md` `Customer Merge Operation.target identity`, `Customer Merge Operation.target notes`, `Customer Merge Operation.source notes label`, `Customer Merge Operation.extra fields` and `Customer Merge Operation.confirmation`, including same-customer and permission inputs.
- [x] T010 [P] [US1] Add integration tests in `backend/tests/integration/test_customer_merge.py` for `Customer Merge Operation.attachments`, `Customer Merge Operation.source records`, `Customer Merge Operation.lock`, rollback on audit/move failure, concurrent source merge, target fields and moved public links.

### Implementation for User Story 1

- [x] T011 [US1] Implement `backend/app/services/customer_merge.py` using the locked target/source transaction and the `data-model.md` target/notes/extras/attachments rules; add `customer.merged` in the same transaction.
- [x] T012 [US1] Implement `POST /api/customers/{target_id}/merge` in `backend/app/api/customers.py` with `require_admin_permission("customers.merge")`, typed confirmation and the result payload.
- [x] T013 [US1] Create `frontend/src/components/CustomerMergeDialog.tsx` with Arabic source search, preview, typed source-house confirmation, destructive warning, progress and errors.
- [x] T014 [US1] Add the admin merge entry to `frontend/src/pages/CustomerDetailPage.tsx`, refresh/navigate to the target after success and render merge activity labels.
- [x] T015 [US1] Add frontend tests in `frontend/tests/CustomerMergeDialog.test.tsx` for preview, confirmation mismatch, success, permission hiding and errors.
- [x] T016 [US1] Add the Playwright customer merge journey in `frontend/e2e/merge.spec.ts` for admin preview/confirmation and result.

**Checkpoint**: Customer merge is independently functional and tested.

---

## Phase 4: User Story 2 - Staff merge selected documents into one PDF (Priority: P1)

**Goal**: A permitted user selects 2–20 PDF/JPG/PNG attachments, orders them, and creates one new PDF
with originals preserved and policy enforced.

**Independent Test**: Follow `quickstart.md` §4–§5: merge PDFs/images in a chosen order, verify page order,
source type/label/link, originals, permissions and policy/encryption/size boundaries.

### Tests for User Story 2

- [x] T017 [P] [US2] Add unit/integration tests in `backend/tests/integration/test_pdf_merge.py` for `Attachment Merge Operation.accepted source types`, `Attachment Merge Operation.sources`, `Attachment Merge Operation.output`, page order, image orientation, encrypted/corrupt/unsupported inputs and output size boundaries.
- [x] T018 [P] [US2] Add contract tests in `backend/tests/contract/test_attachment_merge_api.py` for 2–20 IDs, ownership, permission combinations, audit metadata, originals/public links and no partial output.

### Implementation for User Story 2

- [x] T019 [US2] Implement `backend/app/services/attachment_merge.py` (or extend `backend/app/services/attachments.py`) to store the new PDF with `data-model.md` `Attachment Merge Operation.output source type`, `Attachment Merge Operation.output label`, `Attachment Merge Operation.output size`, `Attachment Merge Operation.PDF policy` and `Attachment Merge Operation.originals`; write `attachment.merged` in the same transaction.
- [x] T020 [US2] Implement `POST /api/customers/{customer_id}/attachments/merge` in `backend/app/api/attachments.py`, requiring `attachments.merge` plus view/upload and returning the new attachment/pages.
- [x] T021 [P] [US2] Add attachment selection mode to `frontend/src/components/AttachmentList.tsx` with checkboxes, move up/down, label, merge progress, Arabic errors and the new merged output; originals stay visible.
- [x] T022 [US2] Add frontend tests in `frontend/tests/AttachmentMerge.test.tsx` for selection bounds, reorder, label, success, error states and permission hiding.
- [x] T023 [US2] Add the Playwright attachment merge journey in `frontend/e2e/merge.spec.ts` for selecting/order/merge and original links.

**Checkpoint**: Attachment merge is independently functional and tested.

---

## Phase 5 - Existing data, links and accountability stay intact (Priority: P2)

**Goal**: Public links, target identity, permissions and Activity remain correct for every merge.

**Independent Test**: Follow `quickstart.md` §2–§6: compare attachment IDs/links before/after, merge
Activity entries, non-permission refusal and auto/bulk absence.

- [x] T024 [P] [US3] Add integration tests in `backend/tests/integration/test_merge_integrity.py` for public-link survival, target attachment preservation, source deletion, note/extra conflict edge cases and concurrent safety.
- [x] T025 [P] [US3] Add permission/no-auto tests in `backend/tests/contract/test_merge_permissions.py` for admin-only customer merge, grantable attachment merge with view/upload, source=target, non-admin refusal and no bulk/automatic endpoint.
- [x] T026 [US3] Add Arabic `customer.merged`/`attachment.merged` labels and metadata display in `frontend/src/lib/audit.ts` and `frontend/src/pages/ActivityPage.tsx` without notes/document contents.
- [x] T027 [US3] Add Playwright integrity journeys in `frontend/e2e/merge.spec.ts` for moved public links, Activity entries and non-admin/permission refusal.

**Checkpoint**: Merge is accountable, link-safe and permission-safe.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, full validation, deployment and close.

- [x] T028 [P] Update `docs/ADMIN-GUIDE.md`, `docs/STAFF-GUIDE.md`, `docs/RUNBOOK.md` and `docs/ACCEPTANCE-EVIDENCE.md` for customer merge (hard delete/notes/extras/links/audit) and attachment merge (types/order/limits/originals).
- [x] T029 [P] Update `specs/010-merge-data-quality/quickstart.md` with validation results/evidence pointers and the merge acceptance rows.
- [x] T030 Run full validation in `specs/010-merge-data-quality/quickstart.md`: backend `pytest`/`ruff` in `backend/`, frontend `lint`/`test`/`build`/`test:e2e` in `frontend/`, PDF/image fixtures, public-link checks, permission matrix and no-secret audit checks; fix failures.
- [x] T031 Apply migration 0010 to the live stack, rebuild backend/frontend (pypdf/Pillow), smoke the merge APIs and verify a real merged PDF on a test customer; record results.
- [x] T032 Run the final `quickstart.md` §1–§6, scan for English leaks and close the feature.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001–T003 start immediately; independent files.
- **Foundational (Phase 2)**: T004–T008 follow Setup; T007 depends on T001/T005; T008 depends on T005; blocks all stories.
- **US1 (Phase 3)**: T009/T010 first; T011 follows T004/T006/T005; T012 follows T011; T013 follows T008; T014 follows T012/T013; T015 follows T013/T014; T016 closes.
- **US2 (Phase 4)**: T017/T018 first; T019 follows T004/T005/T006/T007; T020 follows T019; T021 follows T008/T019; T022 follows T021; T023 closes.
- **US3 (Phase 5)**: T024/T025 can run after US1/US2; T026 follows T006/T008; T027 follows T024–T026.
- **Polish (Phase 6)**: T028/T029 after stories; T030 follows; T031 follows; T032 closes.

### User Story Dependencies

- **US1 (P1)**: independent after Foundational; customer merge MVP.
- **US2 (P1)**: independent after Foundational; attachment PDF merge.
- **US3 (P2)**: depends on both merge operations for link/Audit/privacy checks.
- US1 + US2 are the dual P1 slices; both can be developed in parallel after Foundational.

### Within Each User Story

- Tests before implementation.
- Models/schemas before services; services before endpoints.
- Backend before the consuming UI.
- `CustomerDetailPage.tsx` changes after the customer merge dialog/API.
- `AttachmentList.tsx` changes after the merge API.
- `frontend/e2e/merge.spec.ts` changes are sequential: T016 → T023 → T027.
- No automatic/bulk merge and no undo UI.

---

## Parallel Examples

```text
# Setup
T001 dependencies  |  T002 permissions  |  T003 fixtures

# Foundational
T004 migration/source type  |  T005 schemas  |  T006 audit actions
              (T007 PDF engine → T008 frontend merge client)

# US1
T009 unit tests  |  T010 integration tests
              (T011 service → T012 API → T013 dialog → T014 page → T015 tests → T016 e2e)

# US2
T017 PDF tests  |  T018 merge API contract tests
              (T019 service → T020 API → T021 UI → T022 tests → T023 e2e)

# US3
T024 public-link/edge tests  |  T025 permission/no-auto tests
              (T026 Activity labels → T027 e2e integrity)
```

---

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational.
2. Complete US1: customer merge with safe target identity, note/extra rules, moved links and audit.
3. **STOP and VALIDATE**: `quickstart.md` §1–§3 with test customers and a simulated failure.

### Incremental Delivery

1. Foundation → US1 customer merge → validate.
2. US2 attachment PDF merge → validate order/policy/originals.
3. US3 integrity/audit/permissions → validate.
4. Polish → docs, full validation, live migration, close.

### Notes

- Tests are included because the plan/spec require them.
- Customer merge is hard-delete and administrator-only; attachment merge creates a new PDF and keeps
  originals.
- Target house number/name/block remain; source notes append; extras target-wins.
- `pypdf`/`Pillow` are new backend runtime dependencies; the Docker image must rebuild.
- No automatic/bulk merge, undo UI, duplicate dashboard or 30 MB rule change.


## Implementation status (2026-11-26)

- All 32 tasks implemented.
- Backend: 288 pytest tests, `ruff` clean.
- Frontend: 72 tests, lint/build clean; 28 Playwright tests pass (2 mobile-only skips).
- Migration 0010 applied to the live stack; a live attachment merge produced a verified 3-page PDF with
  `source_type=merge`; the temporary test customer was cleaned up.
- Windows device acceptance and the final physical merge walk-through remain outside this environment.
