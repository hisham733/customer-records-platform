---
description: "Task list for Data Quality Dashboard"
---

# Tasks: Data Quality Dashboard

**Input**: Design documents from `/specs/011-data-quality-dashboard/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because the plan requires normalization, pagination, permissions, 8k performance and
browser validation.

**Organization**: Tasks are grouped by user story so each review flow can be implemented and tested
independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Which user story this task belongs to (US1–US3)
- Every task includes the exact file path or design document it acts on

## Path Conventions

- Backend: `backend/app/`, `backend/tests/`
- Frontend: `frontend/src/`, `frontend/tests/`, `frontend/e2e/`
- Documentation: `docs/`, `specs/011-data-quality-dashboard/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Permission, fixtures and shared frontend client.

- [x] T001 [P] Add `data_quality.view` to `backend/app/services/permissions.py` and add `backend/tests/unit/test_permissions_data_quality.py` proving admins hold it, standard users do not receive it by default, and non-admins cannot pass the admin guard.
- [x] T002 [P] Add shared fixtures in `backend/tests/helpers/data_quality_data.py` for same-name+block, cross-block, blank-block, Arabic variants, attachment counts and 8k grouping; add data-quality mocks to `frontend/tests/helpers.tsx`.
- [x] T003 [P] Create `frontend/src/lib/dataQuality.ts` with typed summary/group/missing-block clients and Arabic labels for the page.

**Checkpoint**: Permission, fixtures and shared client are ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Computed API model, service, read-only endpoints and Arabic page shell.

**⚠️ CRITICAL**: Complete this phase before starting any user story.

- [x] T004 [P] Create `backend/app/schemas/data_quality.py` for `data-model.md` `Data Quality Summary.total_customers`, `Data Quality Summary.duplicate_groups`, `Data Quality Summary.duplicate_customers`, `Data Quality Summary.missing_block_customers`; `Duplicate Candidate Group.group_key`, `Duplicate Candidate Group.normalized_name`, `Duplicate Candidate Group.normalized_block`, `Duplicate Candidate Group.display_name`, `Duplicate Candidate Group.display_block`, `Duplicate Candidate Group.member_count`, `Duplicate Candidate Group.members`; the member fields `Duplicate Candidate Group.members.customer_id`, `Duplicate Candidate Group.members.canonical_house_number`, `Duplicate Candidate Group.members.raw_house_number`, `Duplicate Candidate Group.members.full_name`, `Duplicate Candidate Group.members.block`, `Duplicate Candidate Group.members.attachment_count`, `Duplicate Candidate Group.members.updated_at`; and `Missing Block Record.customer_id`, `Missing Block Record.canonical_house_number`, `Missing Block Record.raw_house_number`, `Missing Block Record.full_name`, `Missing Block Record.block`, `Missing Block Record.attachment_count`, `Missing Block Record.updated_at`.
- [x] T005 Create `backend/app/services/data_quality.py`: one customer+attachment-count snapshot, `normalize_arabic` grouping by name/block, blank-block exclusion, missing-block list, deterministic ordering, summary counts and pagination from `data-model.md` `Duplicate Candidate Group` / `Missing Block Record` / `Duplicate Candidate Group.members`.
- [x] T006 Create the read-only endpoints `GET /api/data-quality/summary`, `/duplicates` and `/missing-block` in `backend/app/api/data_quality.py`, register them in `backend/app/main.py`, and enforce administrator + `data_quality.view`.
- [x] T007 Create the Arabic `/data-quality` page shell in `frontend/src/pages/DataQualityPage.tsx`, add the admin-only route in `frontend/src/App.tsx` and the `جودة البيانات` link in `frontend/src/components/MoreSheet.tsx` / `MorePage.tsx`; use the data-quality client for initial summary.

**Checkpoint**: Read-only APIs and Arabic page shell are ready.

---

## Phase 3: User Story 1 - Administrator reviews possible duplicate customers (Priority: P1) 🎯 MVP

**Goal**: Group and display same normalized name+block customers at different houses, with member counts, links and document counts.

**Independent Test**: Use `quickstart.md` §1–§2: create variants, same/different blocks and zero-document members; confirm only the intended group, summary counts, determinism and pagination.

### Tests for User Story 1

- [x] T008 [P] [US1] Add unit tests in `backend/tests/unit/test_data_quality_grouping.py` for `data-model.md` `Duplicate Candidate Group.normalized_name`, `Duplicate Candidate Group.normalized_block`, `Duplicate Candidate Group.display_name`, `Duplicate Candidate Group.display_block`, `Duplicate Candidate Group.member_count` and `Duplicate Candidate Group.members`, including Arabic variants, cross-block exclusion, blank-block exclusion, zero/attachment counts and ordering.
- [x] T009 [P] [US1] Add contract tests in `backend/tests/contract/test_data_quality_api.py` for summary/duplicate payloads, deterministic pagination, counts and admin-only access.

### Implementation for User Story 1

- [x] T010 [US1] Implement the duplicate-group summary/list rules in `backend/app/services/data_quality.py` using one aggregate query and `normalize_arabic`; no N+1 attachment queries.
- [x] T011 [US1] Add the summary cards and duplicate-groups section to `frontend/src/pages/DataQualityPage.tsx` with group members, house/name/document count, customer links, pagination and «مرشحو التكرار» wording.
- [x] T012 [US1] Add frontend tests in `frontend/tests/DataQualityPage.test.tsx` for summary/groups, variants, counts, empty/loading/error and pagination.
- [x] T013 [US1] Add the Playwright duplicate-review journey in `frontend/e2e/data-quality.spec.ts` with duplicate and non-duplicate fixtures.

**Checkpoint**: Duplicate review is independently usable.

---

## Phase 4: User Story 2 - Administrator finds customers missing a block (Priority: P1)

**Goal**: Paginate and link every customer whose block is null, empty or whitespace, with accurate summary counts.

**Independent Test**: Follow `quickstart.md` §3: create null/empty/whitespace/filled blocks and verify only missing ones appear, with accurate totals and links.

### Tests for User Story 2

- [x] T014 [P] [US2] Add integration tests in `backend/tests/integration/test_data_quality_missing_block.py` for `data-model.md` `Missing Block Record.customer_id`, `Missing Block Record.canonical_house_number`, `Missing Block Record.raw_house_number`, `Missing Block Record.full_name`, `Missing Block Record.block`, `Missing Block Record.attachment_count` and `Missing Block Record.updated_at`, including null/empty/whitespace, pagination and count consistency.

### Implementation for User Story 2

- [x] T015 [US2] Implement the missing-block list in `backend/app/services/data_quality.py` and expose it through `GET /api/data-quality/missing-block` in `backend/app/api/data_quality.py`; keep it separate from duplicate groups.
- [x] T016 [US2] Add the missing-block section to `frontend/src/pages/DataQualityPage.tsx` with house/name/document count, customer links and pagination.
- [x] T017 [US2] Add frontend tests for the missing-block list, empty state, counts and pagination in `frontend/tests/DataQualityPage.test.tsx`.
- [x] T018 [US2] Add the missing-block Playwright journey in `frontend/e2e/data-quality.spec.ts`.

**Checkpoint**: Missing-block review is independently usable.

---

## Phase 5: User Story 3 - Read-only merge hand-off and access control (Priority: P2)

**Goal**: Open the existing 010 merge dialog from a group with source preselected, never write from the dashboard, and refuse non-administrators.

**Independent Test**: Follow `quickstart.md` §4–§5: hand off a group to 010, confirm target/source, type confirmation, verify no view audit/writes and non-admin refusal.

- [x] T019 [P] [US3] Add permission/no-write/no-audit tests in `backend/tests/contract/test_data_quality_access.py` for admin-only access, no write endpoints, view requests creating no audit rows and no customer/attachment changes.
- [x] T020 [US3] Add `initialSourceId` support to `frontend/src/components/CustomerMergeDialog.tsx` and `?mergeSource=` handling in `frontend/src/pages/CustomerDetailPage.tsx`; keep the 010 typed confirmation and permissions unchanged.
- [x] T021 [US3] Add target/member hand-off links in `frontend/src/pages/DataQualityPage.tsx` and update the 010 frontend tests for a preselected source.
- [x] T022 [US3] Add Playwright hand-off/non-admin journeys in `frontend/e2e/data-quality.spec.ts`, including no merge before confirmation.

**Checkpoint**: The dashboard is read-only, admin-gated and hands off safely.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, 8k validation, deployment and close.

- [x] T023 [P] Add a 8k performance test/fixture in `backend/tests/integration/test_data_quality_scale.py` for summary, first duplicate page and first missing-block page under 2 seconds; record the result in `specs/011-data-quality-dashboard/quickstart.md`.
- [x] T024 [P] Update `docs/ADMIN-GUIDE.md`, `docs/STAFF-GUIDE.md`, `docs/RUNBOOK.md` and `docs/ACCEPTANCE-EVIDENCE.md` for the duplicate/missing-block dashboard, 010 hand-off, admin-only access and no-view-audit behavior.
- [x] T025 Run full validation in `specs/011-data-quality-dashboard/quickstart.md`: backend `pytest`/`ruff`, frontend `lint`/`test`/`build`/`test:e2e`, 8k performance, normalization, pagination, permission and no-write checks; fix failures.
- [x] T026 Rebuild/deploy the live stack in `specs/011-data-quality-dashboard/quickstart.md`, smoke the read-only endpoints and dashboard coverage, verify no schema/migration change, and record results.
- [x] T027 Run final `quickstart.md` §1–§7, scan for English leaks and close the feature.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001–T003 start immediately; independent files.
- **Foundational (Phase 2)**: T004–T007 follow Setup; T005 depends on T004/T002; T006 depends on T005; T007 depends on T003/T004. Blocks all stories.
- **US1 (Phase 3)**: T008/T009 first; T010 follows T005; T011 follows T007/T010; T012 follows T011; T013 closes.
- **US2 (Phase 4)**: T014 first; T015 follows T005; T016 follows T007/T015; T017 follows T016; T018 closes.
- **US3 (Phase 5)**: T019 can run after T006; T020 follows existing 010 dialog/API; T021 follows T007/T020; T022 closes.
- **Polish (Phase 6)**: T023/T024 after stories; T025/T026 follow; T027 closes.

### User Story Dependencies

- **US1 (P1)**: duplicate review after Foundational; MVP.
- **US2 (P1)**: missing-block review after Foundational; independent of US1.
- **US3 (P2)**: read-only/permission integrity and hand-off; depends on US1/US2 UI.
- US1 and US2 can be developed in parallel after Foundational.

### Within Each User Story

- Tests before implementation.
- Backend service/API before the page section that consumes it.
- Page before browser tests.
- `frontend/src/pages/DataQualityPage.tsx` changes are sequential: T011 (duplicates) → T016 (missing block) → T021 (hand-off).
- `frontend/e2e/data-quality.spec.ts` is sequential: T013 → T018 → T022.
- No schema/migration, writes or view audit.

---

## Parallel Examples

```text
# Setup
T001 permission  |  T002 fixtures  |  T003 frontend client

# Foundational
T004 schemas  |  T005 service  |  T006 API  |  T007 page shell/route
              (T005 uses T004/T002; T006 uses T005; T007 uses T003/T004)

# US1
T008 grouping unit tests  |  T009 API contract tests
              (T010 service → T011 page → T012 tests → T013 e2e)

# US2
T014 missing-block tests
              (T015 service/API → T016 page → T017 tests → T018 e2e)

# US3
T019 access/no-write tests
              (T020 010 preselected source → T021 hand-off UI → T022 e2e)
```

---

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational.
2. Complete US1 duplicates + US2 missing-block (both P1) for the usable dashboard.
3. **STOP and VALIDATE**: quickstart §1–§3 and 8k performance.
4. Complete US3 hand-off/access; polish and close.

### Incremental Delivery

1. Foundation → duplicate groups → missing blocks.
2. Hand-off to 010 → permissions/no-write proof.
3. Docs, full validation, live smoke.

### Notes

- Tests are included because the plan/spec require them.
- Exactly same normalized name+block, different houses; blank block is missing-block only.
- No schema/migration, fuzzy/name-only matching, confidence score, data writes or view audit.
- 8k summary/first page and no N+1 attachment count.
- The 010 typed confirmation remains the only merge action.


## Implementation status (2026-11-26)

- All 27 tasks implemented.
- Backend: 297 pytest tests, `ruff` clean.
- Frontend: 75 tests, lint/build clean; 32 Playwright tests pass (2 mobile-only skips).
- 8k summary/duplicate/missing pages measured under 2 seconds each.
- 011 itself adds no schema change/migration. A real acceptance bug in user deletion with audit history was fixed by migration 0011; live DB is at 0011.
- Live data-quality summary returned 1 customer, 0 groups, 1 missing-block customer.
- Local Linux acceptance rehearsal: 22 passed, 3 Windows-only skipped. Windows/iPhone acceptance remains.
