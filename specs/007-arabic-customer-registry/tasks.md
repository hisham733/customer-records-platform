---
description: "Task list for Arabic Customer Registry"
---

# Tasks: Arabic Customer Registry

**Input**: Design documents from `/specs/007-arabic-customer-registry/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because plan.md's Testing section, the spec's browser acceptance, and the existing acceptance suite require validation of Arabic/RTL, live search, Excel and PWA behavior.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Which user story this task belongs to (US1–US4)
- Every task includes the exact file path or design document it acts on

## Path Conventions

- Backend: `backend/app/`, `backend/alembic/`, `backend/tests/`
- Frontend: `frontend/src/`, `frontend/tests/`, `frontend/e2e/`, `frontend/index.html`
- Documentation: `docs/`, `specs/007-arabic-customer-registry/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Arabic assets, catalog, data columns, normalization and browser-test scaffolding.

- [x] T001 [P] Add `@playwright/test` as a dev dependency and a `test:e2e` script in `frontend/package.json`; update the lockfile.
- [x] T002 [P] Add the self-hosted Amiri and IBM Plex Sans Arabic fonts from the people-registry `public/fonts` into `frontend/public/fonts`; configure `fontFamily` and `@font-face` in `frontend/tailwind.config.ts` and `frontend/src/index.css`; set the RTL base, safe-area and logical-spacing defaults.
- [x] T003 [P] Create `frontend/src/lib/strings.ts` (Arabic catalog) and update `frontend/src/lib/format.ts` for Arabic month names with Latin digits for house numbers and counts.
- [x] T004 [P] Update `frontend/index.html` to `lang="ar" dir="rtl"`, with Arabic title, Apple title and manifest/meta values.
- [x] T005 [P] Create `backend/alembic/versions/0007_customer_block_search.py` and update `backend/app/models/customer.py` for `data-model.md` `Customer.block` (nullable, 100, non-identifying) and `Customer.search_text` (internal, non-null); keep `Customer.canonical_house_number` unique.
- [x] T006 [P] Create `backend/app/services/arabic.py` with the normalization rules from `contracts/arabic-search.md`; add `backend/tests/unit/test_arabic_normalization.py`.
- [x] T007 [P] Add Arabic user-facing messages in `backend/app/schemas/messages_ar.py` and the frontend code-to-Arabic mapping in `frontend/src/lib/errorMessages.ts` for duplicate, validation, permission, import-issue and generic errors; add tests.
- [x] T008 [P] Create `frontend/playwright.config.ts` and the `frontend/e2e/` scaffold with Arabic locale, RTL, `ignoreHTTPSErrors`, `E2E_BASE_URL` and test-data cleanup conventions.

**Checkpoint**: Arabic assets, catalog, columns, normalization and Playwright are ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Customer data/search behavior and the shared client contract every story uses.

**⚠️ CRITICAL**: Complete this phase before starting any user story.

- [x] T009 Update `backend/app/schemas/customers.py`, `backend/app/services/customers.py` and `backend/app/api/customers.py` to accept/return `data-model.md` `Customer.block` and rebuild `Customer.search_text` from `Customer.full_name`, `Customer.block`, `Customer.canonical_house_number`, `Customer.raw_house_number` and `Customer.notes`; keep duplicate rejection on `Customer.canonical_house_number` only; add backend tests.
- [x] T010 [P] Create the idempotent `backend/app/tools/backfill_search_text.py` per `data-model.md` `Customer.search_text`; add `backend/tests/unit/test_backfill_search_text.py`, and verify it never changes house-number identity or notes.
- [x] T011 Run `alembic upgrade head` for `backend/alembic/versions/0007_customer_block_search.py` and the backfill CLI against the stack; smoke-test `backend/app/api/customers.py` `GET /api/customers?q=` with an Arabic variant and confirm `block` appears in the API response.
- [x] T012 [P] Update `frontend/src/lib/customers.ts` for the new `block` field and an abortable list request; add `frontend/tests/customers.test.ts` for the payload and cancellation behavior.

**Checkpoint**: The customer data/search foundation is ready; user stories can begin in parallel.

---

## Phase 3: User Story 1 - Arabic-first daily customer work (Priority: P1) 🎯 MVP

**Goal**: Every page is Arabic and RTL, customers use name/block/housing/note, and the primary navigation is Customers, Add, Scan, Excel, More with Status under More.

**Independent Test**: Follow `quickstart.md` §1–§2 on a phone and desktop: Arabic/RTL everywhere, no English UI, four fields, house-number normalization, duplicate rules, Add tab, Status under More, and the app opens on Customers.

### Implementation for User Story 1

- [x] T013 [US1] Update `frontend/src/components/AppShell.tsx`, `TopBar.tsx`, `BottomNav.tsx`, `MoreSheet.tsx` and `frontend/src/App.tsx`: Arabic RTL, primary destinations Customers/Add/Scan/Excel/More, Status at `/status` under More, root and sign-in destination `/customers`, and the new `/customers/new` route.
- [x] T014 [P] [US1] Make `frontend/src/pages/LoginPage.tsx` and `ChangePasswordPage.tsx` Arabic/RTL and use the Arabic error catalog.
- [x] T015 [P] [US1] Update `frontend/src/pages/CustomersPage.tsx`, `CustomerDetailPage.tsx`, `components/CustomerTable.tsx`, `CustomerForm.tsx` and the new `frontend/src/pages/NewCustomerPage.tsx` for Arabic/RTL and `data-model.md` `Customer.block`; keep house-number normalization and duplicate handling unchanged.
- [x] T016 [P] [US1] Make `frontend/src/components/AttachmentList.tsx`, `UploadDropzone.tsx`, `ScannerModal.tsx`, `CropEditor.tsx` and `CameraCheck.tsx` Arabic/RTL, including camera, crop and document messages.
- [x] T017 [P] [US1] Make `frontend/src/pages/ExcelSyncPage.tsx`, `components/ImportJobTable.tsx`, `ImportIssueList.tsx` and `ExportButton.tsx` Arabic/RTL (presentation only; data exchange is US3).
- [x] T018 [P] [US1] Make `frontend/src/pages/UsersPage.tsx`, `StatusPage.tsx`, `BrandingPage.tsx` and their tables/forms Arabic/RTL.
- [x] T019 [US1] Apply Arabic RTL logical utilities across all pages/components: replace physical left/right spacing with `ps/pe/ms/me/start/end`, keep safe-area insets, 44×44 px targets, 16 px inputs, keyboard focus and reduced motion.
- [x] T020 [P] [US1] Update the existing frontend tests for Arabic strings and RTL/nav behavior; add `frontend/tests/AppShell.test.tsx` and `MoreSheet.test.tsx` proving Add, Status under More and the Arabic labels.
- [x] T021 [US1] Add Playwright journeys in `frontend/e2e/arabic-registry.spec.ts` for sign-in, RTL, four-field create/edit, duplicate rejection, Add, Status under More and 320 px/desktop layout.
- [ ] T022 [US1] Run `quickstart.md` §1–§2 on an iPhone, Android phone and desktop; fix Arabic labels, RTL, fields and navigation issues.

**Checkpoint**: The Arabic customer registry is usable on phone and desktop before US2–US4.

---

## Phase 4: User Story 2 - Live customer search (Priority: P1)

**Goal**: Search updates live while typing across name, block, housing and note, with Arabic variants, no submit requirement and stale results ignored at 8,000 customers.

**Independent Test**: Follow `quickstart.md` §3: type on the customer list, confirm results update without Search, Arabic variants match, old responses never replace newer ones, and the 8k p95 target is met.

- [x] T023 [US2] Create `frontend/src/lib/useDebouncedValue.ts`; update `frontend/src/pages/CustomersPage.tsx` and `frontend/src/lib/customers.ts` for the debounced live query, `AbortController`, page reset, latest-only rendering and an Arabic loading/empty state.
- [x] T024 [P] [US2] Add backend tests in `backend/tests/integration/test_customer_search_arabic.py` for variants (`احمد`/`أحمد`, `مصطفي`/`مصطفى`), diacritics, block, housing and note searches; confirm `Customer.search_text` usage and 8k behavior.
- [x] T025 [P] [US2] Add frontend tests in `frontend/tests/CustomersPage.live-search.test.tsx` for live updates, abort/stale results, empty state and Arabic strings.
- [x] T026 [US2] Add the Playwright live-search journey in `frontend/e2e/arabic-registry.spec.ts` for typing, Arabic variants and the no-submit behavior.
- [x] T027 [US2] Run the 8,000-record search check and `quickstart.md` §3; record the p95 and live-update timings.

**Checkpoint**: Live search is independently testable and meets the 8k target.

---

## Phase 5: User Story 3 - Arabic data exchange (Priority: P2)

**Goal**: Arabic Excel export, Arabic/English import aliases, Arabic issue reports and Arabic reconciliation with the block field, without changing the unique house-number identity.

**Independent Test**: Follow `quickstart.md` §4: export Arabic sheets/headers, re-import the Arabic export, import the existing English workbook, confirm block/duplicate behavior and read Arabic issue and reconciliation reports.

### Implementation for User Story 3

- [x] T028 [P] [US3] Update `backend/app/excel/headers.py` for the Arabic and English aliases in `contracts/excel-arabic.md`, including `data-model.md` `Customer.block` and the housing/name/note aliases; add header-mapping tests.
- [x] T029 [P] [US3] Update `backend/app/excel/export_workbook.py` for Arabic sheet names/headers, `data-model.md` `Customer.block`, the raw-value column and RTL sheet view; add export tests.
- [x] T030 [US3] Update `backend/app/services/excel_import.py` and `backend/app/excel/import_workbook.py` to store `data-model.md` `Customer.block`, rebuild `Customer.search_text`, preserve `Customer.extra_fields` and Arabic issue messages; add import tests.
- [x] T031 [P] [US3] Update `backend/app/excel/report_workbook.py` for the Arabic issue-report headers and messages; add report tests.
- [x] T032 [P] [US3] Update `backend/app/tools/reconcile_compare.py` and `backend/app/tools/reconcile_import.py` for Arabic summary/customers/decisions with `data-model.md` `Customer.block`; add reconciliation tests.
- [x] T033 [US3] Update `tests/acceptance/test_excel_export.py`, `test_excel_import.py`, `test_import_report.py` and the backend import/reconciliation tests for Arabic sheet/header names, English aliases, block and the 8k path.
- [x] T034 [US3] Run `quickstart.md` §4 with the Arabic and English workbooks; confirm export/re-import, block, duplicate and issue/reconciliation results.

**Checkpoint**: Arabic data exchange is complete and preserves the non-destructive import rules.

---

## Phase 6: User Story 4 - Arabic installable app (Priority: P2)

**Goal**: The installed app presents an Arabic name/description/direction, opens standalone, keeps the current icon behavior and shows Arabic offline states.

**Independent Test**: Follow `quickstart.md` §5: install on iOS Safari and Android Chrome, confirm the Arabic name, RTL, standalone and icon; stop the server and confirm the Arabic unreachable state.

- [x] T035 [P] [US4] Update `backend/app/services/branding.py` manifest to the Arabic name «سجل العملاء», short name, Arabic description, `lang="ar"` and `dir="rtl"`; update `backend/tests/integration/test_branding_manifest.py`.
- [x] T036 [P] [US4] Make `frontend/src/components/InstallHint.tsx`, `MoreSheet.tsx` install guidance and the Apple/meta text Arabic; keep the existing logo/icon and re-add guidance.
- [x] T037 [US4] Update `frontend/tests/PwaInstall.test.tsx` for the Arabic manifest/name/direction and install guidance.
- [ ] T038 [US4] Install on an iPhone and Android phone; verify the Arabic name, RTL, standalone, icon, session/expiry and Arabic unreachable state; record the results in `specs/007-arabic-customer-registry/quickstart.md`.

**Checkpoint**: The installable app is Arabic and independently verified.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, no-English verification, full validation and the phase-5 follow-up.

- [x] T039 [P] Write the Arabic `docs/ADMIN-GUIDE.md` and `docs/STAFF-GUIDE.md`; update the Arabic UI/navigation/app-name notes in `docs/RUNBOOK.md`; keep `docs/INSTALL.md` English for the installer.
- [x] T040 [P] Update `docs/ACCEPTANCE-EVIDENCE.md` and the phase-5 notes to state that the English evidence is obsolete and the acceptance/device screenshots must be re-taken after 007.
- [x] T041 [P] Verify no English interface strings remain: scan `frontend/src` for hardcoded English, run the Playwright text checks, and fix any leaks.
- [x] T042 Run the full validation: backend `pytest` and `ruff check`, frontend `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`, the acceptance suite and the 8k live-search check; fix all failures per `specs/007-arabic-customer-registry/quickstart.md`.
- [ ] T043 Run the phase‑5 regression/device checks (T020–T025, T030–T033, T040, T054–T057) in `specs/005-verification-qa-backup/tasks.md` on the final Arabic system; record the new evidence in `docs/ACCEPTANCE-EVIDENCE.md` and leave the old English rows superseded.
- [x] T044 [P] Review SC-001–SC-012 in `specs/007-arabic-customer-registry/spec.md` and record the outcome of each in `specs/007-arabic-customer-registry/quickstart.md`; list deviations.
- [ ] T045 Re-run `quickstart.md` §1–§6 after T039–T044, confirm the Arabic registry, live search, Excel, PWA and regressions, and close the feature.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 first (dependency install); T002/T003/T004/T005/T006/T007/T008 can run in parallel; T005 and T006 feed T009; T007 feeds the error displays; T008 is independent.
- **Foundational (Phase 2)**: T009 follows T005/T006; T010 and T012 can run in parallel with T009; T011 follows T009/T010.
- **US1 (Phase 3)**: T013 first; T014–T018 can run in parallel; T019 follows the pages; T020 follows the pages; T021 follows T013–T019; T022 closes the story.
- **US2 (Phase 4)**: T023 first; T024 and T025 can run in parallel; T026 follows T023; T027 closes the story. T023 depends on T009/T012.
- **US3 (Phase 5)**: T028/T029/T031/T032 can run in parallel; T030 follows T028; T033 follows the implementation; T034 closes the story.
- **US4 (Phase 6)**: T035 and T036 can run in parallel; T037 follows; T038 closes the story.
- **Polish (Phase 7)**: T039/T040/T041/T044 can run in parallel after the stories; T042 follows; T043 follows T042; T045 closes.

### User Story Dependencies

- **US1 (P1)**: independent after Setup/Foundational; the MVP for Arabic daily use.
- **US2 (P1)**: independent after Foundational; live search on the customer list.
- **US3 (P2)**: independent after Foundational; Excel/reconciliation.
- **US4 (P2)**: independent after Setup/Foundational; installable app.

### Parallel Execution Examples

```text
# Setup
T002 fonts/assets  |  T003 strings/format  |  T004 index.html
T005 migration/model  |  T006 normalization  |  T007 Arabic errors  |  T008 Playwright config

# Foundational
T010 backfill CLI  |  T012 frontend customer types
          (T009 API first; T011 after T009/T010)

# US1 pages
T014 auth screens | T015 customers/fields | T016 documents/scan | T017 Excel UI | T018 users/status/branding
          (T013 shell first; T019/T020 after the pages)

# US2 live search
T024 backend Arabic-search tests  |  T025 frontend live-search tests
          (T023 first; T026 after T023)

# US3 Excel
T028 headers | T029 export | T031 issue report | T032 reconciliation
          (T030 after T028; T033 after the implementation)

# US4 installable
T035 manifest  |  T036 install guidance
          (T037 after T035/T036)
```

## Implementation Strategy

### MVP First (P1 slice)

1. Complete Setup (T001–T008) and Foundational (T009–T012).
2. Complete US1 (T013–T022) and US2 (T023–T027).
3. **STOP and VALIDATE**: `quickstart.md` §1–§3 on phone and desktop. The Arabic registry with live search is the MVP.

### Incremental Delivery

1. US1 → Arabic/RTL customer registry.
2. US2 → live search.
3. US3 → Arabic Excel/reconciliation.
4. US4 → Arabic installable app.
5. Polish → guides, no-English audit, full validation and phase‑5 re-run.

### Notes

- Tests are included per plan.md and the spec's browser acceptance.
- Same-file tasks run in order: `CustomersPage.tsx` (T015 → T023), `excel_import.py` (T030 → T033), `branding.py` (T035 → tests), `App.tsx` (T013 → T035/T036 if touched).
- Customer block/search fields are cited from `data-model.md` in T005, T009, T015, T028, T029, T030 and T032; the installed-app manifest changes are in T035.
- The phase‑5 English acceptance evidence is obsolete after this feature; re-run it on the final Arabic/settings system.
- No settings, audit, backup scheduler, merge or editable app name in this feature; those are 008/009.


## Implementation status (2026-11-25)

- Backend: 232 pytest tests pass; `ruff check` clean; migration 0007 applied to the live stack and
  `backfill_search_text` run.
- Frontend: lint/build clean; 61 unit tests pass; 14 Playwright tests pass (2 mobile-only skips).
- Open manual/device tasks: T022, T038, T043 and T045. These need the physical iPhone, Android phone,
  Windows desktop and the phase‑5 device matrix; they cannot be completed from this environment.
- Live stack: `records-live-backend-1` and `records-live-frontend-1` rebuilt with the Arabic UI;
  manifest serves `lang=ar`, `dir=rtl`, name «سجل العملاء». The admin password on the live demo is not
  the `.env` bootstrap value, so the authenticated live API smoke was not repeated.
