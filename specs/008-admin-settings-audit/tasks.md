---
description: "Task list for Admin Console — In-App Settings & Audit Log"
---

# Tasks: Admin Console — In-App Settings & Audit Log

**Input**: Design documents from `/specs/008-admin-settings-audit/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because the plan's Testing section, the spec's success criteria, and the contracts
require validation of settings boundaries, the shared file policy, audit coverage, append-only
behavior and the admin UI.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested
independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Which user story this task belongs to (US1–US3)
- Every task includes the exact file path or design document it acts on

## Path Conventions

- Backend: `backend/app/`, `backend/alembic/`, `backend/tests/`
- Frontend: `frontend/src/`, `frontend/tests/`, `frontend/e2e/`
- Documentation: `docs/`, `specs/008-admin-settings-audit/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Permission flags, shared extension labels and test fixtures needed by every story.

- [x] T001 [P] Add `settings.manage` and `audit.view` to `backend/app/services/permissions.py` and add `backend/tests/unit/test_permissions_settings.py` proving the flags validate, administrators hold them implicitly, and standard users do not receive them by default.
- [x] T002 [P] Create `frontend/src/lib/fileTypes.ts` with the 11 extension labels/accept helpers and add the Arabic Settings/Activity labels to `frontend/src/lib/strings.ts`.
- [x] T003 [P] Add shared test fixtures in `backend/tests/helpers/settings_audit.py` and `frontend/tests/helpers.tsx` for a default settings row, audit-event factory, settings/audit mocks and the provider wrapper.

**Checkpoint**: Permission names, shared labels and test fixtures are ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Settings/audit persistence, policy and access guards every user story depends on.

**⚠️ CRITICAL**: Complete this phase before starting any user story.

- [x] T004 [P] Create `backend/alembic/versions/0008_app_settings_audit.py` for `data-model.md` `Application Settings.id`, `Application Settings.app_name`, `Application Settings.app_short_name`, `Application Settings.allowed_extensions`, `Application Settings.max_file_size_bytes`, `Application Settings.version`, `Application Settings.updated_by`, `Application Settings.updated_at`, and `Audit Event.id`, `Audit Event.occurred_at`, `Audit Event.actor_user_id`, `Audit Event.actor_username`, `Audit Event.actor_full_name`, `Audit Event.action`, `Audit Event.entity_type`, `Audit Event.entity_id`, `Audit Event.metadata`, `Audit Event.source_ip`, `Audit Event.user_agent`; include the singleton/JSON/limit checks, indexes and append-only trigger.
- [x] T005 [P] Create `backend/app/models/app_settings.py` for `data-model.md` `Application Settings.id`, `.app_name`, `.app_short_name`, `.allowed_extensions`, `.max_file_size_bytes`, `.version`, `.updated_by`, `.updated_at`, with the default constants shared by the service.
- [x] T006 [P] Create `backend/app/models/audit_event.py` for `data-model.md` `Audit Event.id`, `.occurred_at`, `.actor_user_id`, `.actor_username`, `.actor_full_name`, `.action`, `.entity_type`, `.entity_id`, `.metadata`, `.source_ip`, `.user_agent`; expose no update/delete path.
- [x] T007 [P] Create `backend/app/schemas/app_settings.py` and `backend/app/schemas/audit.py` for the public/admin settings payloads and the Activity event/filter/page payloads in `contracts/settings-api.md` and `contracts/audit-api.md`.
- [x] T008 Create `backend/app/services/app_settings.py`: lazy default row, validation of `data-model.md` `Application Settings.app_name`, `.app_short_name`, `.allowed_extensions`, `.max_file_size_bytes`, `.version`; expose `FilePolicy`.
- [x] T009 Create the `FilePolicy` layer in `backend/app/services/file_types.py` for `data-model.md` `Attachment policy.allowed_extensions`, `Attachment policy.max_file_size_bytes`, `Attachment policy.max_file_size_mb`; keep 30 MB as the hard ceiling and preserve the existing extensions/signatures.
- [x] T010 Create `backend/app/services/audit.py` for `data-model.md` `Audit Event.actor_user_id`, `.actor_username`, `.actor_full_name`, `.action`, `.entity_type`, `.entity_id`, `.metadata`, `.source_ip`, `.user_agent`; implement the action catalog, transactional `record`, best-effort sign-in events and the Activity query.
- [x] T011 Add the administrator-plus-permission guard in `backend/app/auth/dependencies.py`; require both the administrator role and `settings.manage` / `audit.view` for the new APIs.

**Checkpoint**: Tables, settings/policy service, audit service and guards are ready.

---

## Phase 3: User Story 1 - Admin configures the app and file policy (Priority: P1) 🎯 MVP

**Goal**: An administrator edits the Arabic app name/short name, allowed attachment types and 1–30 MB
lower-only maximum; the name reaches the app/manifest and the policy is saved with an audit entry.

**Independent Test**: Follow `quickstart.md` §1–§3 as an administrator: change the name and see it in
the app/manifest, set 5 MB and reject a 6 MB upload, disable `.doc` while an existing `.doc` still
opens, reject 0.5/31 MB settings, and confirm a standard user is refused.

### Tests for User Story 1

- [x] T012 [P] [US1] Add unit tests in `backend/tests/unit/test_app_settings.py` for `data-model.md` `Application Settings.app_name`, `.app_short_name`, `.allowed_extensions`, `.max_file_size_bytes`, `.version`, defaults, whole-MB boundaries, at-least-one-type and no-op saves.
- [x] T013 [P] [US1] Add contract/integration tests in `backend/tests/contract/test_settings_api.py` for the public/admin read and update, ETag/304, admin-only access, 422 codes, version/updater changes, and the audit rollback when the audit write fails.

### Implementation for User Story 1

- [x] T014 [US1] Implement `backend/app/api/settings.py` (`GET /api/settings`, `GET /api/settings/public`, `PUT /api/settings`) and register it in `backend/app/main.py`; write `settings.updated` in the same transaction.
- [x] T015 [US1] Update `backend/app/services/branding.py` and `backend/tests/integration/test_branding_manifest.py` so the manifest name/short name come from settings while the existing Arabic/RTL PWA behavior stays.
- [x] T016 [P] [US1] Implement `frontend/src/pages/SettingsPage.tsx` with the Arabic form, extension checkboxes, 1–30 MB validation, save/toast, installed-app warning and field errors from `contracts/ui-settings-activity.md`.
- [x] T017 [US1] Add the `/settings` route and administrator-only Settings link in `frontend/src/App.tsx`, `frontend/src/components/MoreSheet.tsx`, `frontend/src/pages/MorePage.tsx`; use the settings provider for `frontend/src/components/ui/Logo.tsx` and the document title.
- [x] T018 [US1] Add frontend tests in `frontend/tests/SettingsPage.test.tsx` for loading, validation, save, the warning, provider/name refresh and non-admin behavior.
- [x] T019 [US1] Add the Playwright settings journey in `frontend/e2e/admin-console.spec.ts` for name/short-name change, manifest/title update and admin-only access.

**Checkpoint**: The admin settings slice is independently usable and tested.

---

## Phase 4: User Story 2 - Admin reviews who changed what (Priority: P1)

**Goal**: An administrator sees an Arabic, append-only Activity screen with actor, action, target and
minimal metadata for sign-in events and all successful data changes.

**Independent Test**: Follow `quickstart.md` §4–§6: perform sign-in failure/success, customer,
attachment, import, user, branding and settings changes; confirm every entry, filters, pagination,
no sensitive values and rejected `UPDATE`/`DELETE`.

### Tests for User Story 2

- [x] T020 [P] [US2] Add unit tests in `backend/tests/unit/test_audit_service.py` for the action catalog, actor snapshots, failed sign-in without a password, minimal metadata, no notes/content/secrets and best-effort sign-in behavior.
- [x] T021 [P] [US2] Add contract tests in `backend/tests/contract/test_audit_api.py` for admin-only access, date/action/actor filters, pagination, newest-first ordering and the documented `422` cases.
- [x] T022 [P] [US2] Add integration tests in `backend/tests/integration/test_audit_events.py` for coverage of every action, customer-delete attachment count, import job-level events, append-only trigger and the 10,000-event/50-row performance target.

### Implementation for User Story 2

- [x] T023 [US2] Add transactional audit hooks for customer create/update/delete and attachment upload/delete in `backend/app/services/customers.py`, `backend/app/services/attachments.py` and their `backend/app/api/` callers; no note/content in metadata and no event for rejected validation attempts.
- [x] T024 [US2] Add audit hooks for sign-in success/failure, password change, user changes and branding save/reset in `backend/app/api/auth.py`, `backend/app/services/users.py`, `backend/app/services/branding.py` and their API callers.
- [x] T025 [US2] Add job-level `import.started`, `import.completed` and `import.failed` audit events in `backend/app/services/import_jobs.py`, `backend/app/services/excel_import.py` and `backend/app/api/excel.py`; do not log each legacy file.
- [x] T026 [US2] Implement `backend/app/api/audit.py` (`GET /api/audit/events`) and register it in `backend/app/main.py`; use the indexes, inclusive office-local date filters and `audit.view` guard.
- [x] T027 [P] [US2] Implement `frontend/src/pages/ActivityPage.tsx` with Arabic filters, table, details, pagination, empty/loading/error states and the action-label catalog from `contracts/ui-settings-activity.md`.
- [x] T028 [US2] Add the `/activity` route and administrator-only Activity link in `frontend/src/App.tsx`, `frontend/src/components/MoreSheet.tsx`, `frontend/src/pages/MorePage.tsx`.
- [x] T029 [US2] Add frontend tests in `frontend/tests/ActivityPage.test.tsx` for filters, pagination, action labels, error/empty states and no secrets.
- [x] T030 [US2] Add the Playwright Activity journey in `frontend/e2e/admin-console.spec.ts` for a settings change and a customer/attachment action appearing in the filtered log.

**Checkpoint**: The audit slice is independently usable and tested.

---

## Phase 5: User Story 3 - Staff experience the configured policy consistently (Priority: P2)

**Goal**: Every attachment surface uses the active types/limit, shows the active rule before submission,
and existing attachments remain readable after a settings change.

**Independent Test**: Follow `quickstart.md` §2–§3 with a lowered limit and a disabled type: try an
allowed upload, an oversized upload, a disabled type, a scanner PDF and a legacy file; confirm the same
Arabic reason everywhere and existing files still open.

### Tests for User Story 3

- [x] T031 [P] [US3] Add backend integration tests in `backend/tests/integration/test_file_policy.py` for 1 MB, 30 MB, 30 MB + 1 byte, disabled types, scanner PDFs, legacy ingestion, no partial storage and existing oversized/disabled-type downloads.
- [x] T032 [P] [US3] Add frontend tests in `frontend/tests/FilePolicy.test.tsx` for the provider policy, picker `accept`/hint, disabled-type rejection display and scanner maximum.

### Implementation for User Story 3

- [x] T033 [US3] Apply `FilePolicy` to `backend/app/services/attachments.py`, `backend/app/excel/legacy_ingestion.py` and `backend/app/services/excel_import.py`, including Arabic active-limit messages and the job-level import audit count.
- [x] T034 [US3] Apply the shared policy in `frontend/src/components/UploadDropzone.tsx`, `frontend/src/components/ScannerModal.tsx` and `frontend/src/lib/pdf.ts`; show enabled types/active MB and use the active maximum for scan assembly.
- [x] T035 [US3] Add the Playwright policy journey in `frontend/e2e/admin-console.spec.ts` for a 5 MB setting, rejected 6 MB upload, disabled type and an existing file still opening.

**Checkpoint**: Settings, audit and the consistent staff policy all work independently.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, full validation, deployment and feature close.

- [x] T036 [P] Update `docs/ADMIN-GUIDE.md`, `docs/STAFF-GUIDE.md` and `docs/RUNBOOK.md` for Settings, Activity, app-name re-add, file policy, 1–30 MB, audit privacy and append-only behavior.
- [x] T037 [P] Update `docs/ACCEPTANCE-EVIDENCE.md` automated results and add the 008 settings/audit evidence pointers; note that the 007 device rows remain separate.
- [x] T038 Run the full validation from `quickstart.md`: backend `pytest` and `ruff`, frontend `lint`, `test`, `build`, `test:e2e`, the 10k Activity check and the regression flows; fix failures.
- [x] T039 Apply migration 0008 to the live stack, rebuild backend/frontend, smoke-test public settings, the Arabic manifest, admin settings and Activity; record the result.
- [x] T040 Run the final `quickstart.md` §1–§7 on phone and desktop, scan `frontend/src` for English leaks and close the feature.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001–T003 can start immediately; they are independent files.
- **Foundational (Phase 2)**: T004–T011 follow Setup; T008 follows T005/T007; T009 follows T008; T010 follows T006/T007; T011 can run after T001. This phase blocks all stories.
- **US1 (Phase 3)**: T012/T013 first; T014 follows T008/T010; T015 follows T014; T016 follows T011; T017 follows T016; T018 follows T017; T019 closes.
- **US2 (Phase 4)**: T020–T022 first; T023/T024 follow T010; T025 follows T010; T026 follows T010/T021; T027 follows T011; T028 follows T027; T029 follows T028; T030 closes.
- **US3 (Phase 5)**: T031/T032 first; T033 follows T009/T008 and runs after T023 (same attachments/excel files); T034 follows T011/T033; T035 closes.
- **Polish (Phase 6)**: T036/T037 can run after US1–US3; T038 follows them; T039 follows T038; T040 closes.

### User Story Dependencies

- **US1 (P1)**: independent after Setup/Foundational; the settings MVP.
- **US2 (P1)**: independent after Foundational; the audit slice.
- **US3 (P2)**: independent after Foundational and the provider; integrates with US1 settings and US2 audit counts.
- US1 and US2 are both P1; ship them together for the admin console, but each has its own checkpoint.

### Within Each User Story

- Tests before implementation.
- Models/schemas before services; services before endpoints.
- Backend before the page that consumes it.
- Page before its browser test.
- Same-file tasks run in order: `frontend/src/App.tsx` (T017 → T028), `frontend/src/components/MoreSheet.tsx` (T017 → T028), `backend/app/services/attachments.py` (T023 → T033), `backend/app/services/excel_import.py` (T025 → T033), `frontend/e2e/admin-console.spec.ts` (T019 → T030 → T035).

---

## Parallel Examples

```text
# Setup
T001 permissions  |  T002 extension labels/strings  |  T003 test fixtures

# Foundational
T004 migration  |  T005 settings model  |  T006 audit model  |  T007 schemas
              (T008 settings service → T009 policy; T010 audit service; T011 guard)

# US1
T012 settings unit tests  |  T013 settings contract tests
              (T014 API → T015 manifest; T016 page → T017 routes/name → T018 tests → T019 e2e)

# US2
T020 audit unit  |  T021 audit contract  |  T022 audit integration
              (T023/T024/T025 hooks → T026 API → T027 page → T028 route → T029 tests → T030 e2e)

# US3
T031 policy integration tests  |  T032 policy frontend tests
              (T033 backend surfaces → T034 frontend surfaces → T035 e2e)
```

---

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational.
2. Complete US1: settings persisted, validated, admin screen, manifest/name and audit of settings.
3. **STOP and VALIDATE**: `quickstart.md` §1–§3 as an administrator.

US2 is the second P1 slice and should ship with US1 for the admin console; it can be developed in
parallel once the audit service exists. US3 follows.

### Incremental Delivery

1. Foundation → US1 settings → validate.
2. US2 audit → validate activity/filters/append-only.
3. US3 shared staff policy → validate all upload surfaces.
4. Polish → docs, full validation, live deploy, close.

### Notes

- Tests are included because the plan/spec require them.
- 30 MB remains the hard ceiling; the settings value is lower-only.
- Rejected customer/upload validation attempts are not audited; sign-in/import failures are.
- Backup control is 009 and merge/data quality is 010; no backup/merge work here.
- All new UI is Arabic/RTL; use the existing `strings.ts`, `errorMessage`, provider and logical
  utilities.


## Implementation status (2026-11-26)

- All 40 tasks implemented.
- Backend: 259 pytest tests, `ruff` clean.
- Frontend: 67 tests, lint/build clean; 20 Playwright tests pass (2 mobile-only skips).
- Migration 0008 applied to the live stack; public settings and Arabic manifest smoke tested.
- Live host note: `SITE_ADDRESS` must match the host LAN address; the smoke used
  `--resolve <site-address>:443:127.0.0.1`. Update the address/DNS before device access.
