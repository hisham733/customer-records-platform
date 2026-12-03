---
description: "Task list for Classic Warm UI, Installable PWA & Custom Branding"
---

# Tasks: Classic Warm UI, Installable PWA & Custom Branding

**Input**: Design documents from `/specs/006-ui-pwa-branding/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because plan.md's Testing section and the acceptance criteria require validation of colour, authorization, live updates, and installation.

**Organization**: Tasks are grouped by user story so each story can be implemented, tested, and delivered independently.

> Implementation status 2026-11-25: 47/53 complete. The steps shared or regressed by the feature are verified; the remaining tasks are device or manual validation: T024, T030, T040, T045, T049, T051.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Which user story this task belongs to (US1–US4)
- Every task includes the exact file path or design document it acts on

## Path Conventions

- Backend: `backend/app/`, `backend/alembic/`, `backend/tests/`
- Frontend: `frontend/src/`, `frontend/tests/`, `frontend/index.html`
- Documentation: `docs/`, `specs/006-ui-pwa-branding/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Add the dependencies and shared foundations every story needs.

- [X] T001 Add `@radix-ui/react-dialog`, `lucide-react`, and the dev dependency `vite-plugin-pwa` to `frontend/package.json`; update the lockfile and install.
- [X] T002 [P] Create the Classic Warm tokens from `research.md` §1 in `frontend/src/index.css` and `frontend/tailwind.config.ts`: light/dark CSS variables, serif/sans/mono stacks, radii, soft shadows, safe-area spacing, and dark mode following the device.
- [X] T003 Create the shared UI primitives in `frontend/src/components/ui/`: `Button.tsx`, `IconButton.tsx`, `Card.tsx`, `Field.tsx`, `Chip.tsx`, `EmptyState.tsx`, `Skeleton.tsx`, and `Logo.tsx` (default warm mark).
- [X] T004 [P] Create `backend/alembic/versions/0006_branding.py` and `backend/app/models/branding.py` with `data-model.md` `Branding Profile.id`, `Branding Profile.accent_color`, `Branding Profile.logo_png`, `Branding Profile.icon_180`, `Branding Profile.icon_192`, `Branding Profile.icon_512`, `Branding Profile.icon_maskable_512`, `Branding Profile.version`, `Branding Profile.updated_by`, and `Branding Profile.updated_at`; enforce the singleton, hex, and version constraints and seed the default row.
- [X] T005 [P] Add the committed default PNG assets `backend/app/assets/branding/logo.png`, `icon-180.png`, `icon-192.png`, `icon-512.png`, and `icon-maskable-512.png`.
- [X] T006 Create `backend/app/schemas/branding.py` and `backend/app/services/branding.py` to validate `data-model.md` `Branding Profile.accent_color` (hex, WCAG contrast, derived dark variant and readable contrast), `Branding Profile.logo_png` and the four icon fields (PNG signature, exact dimensions, size limits), increment `Branding Profile.version`, update `Branding Profile.updated_by`/`updated_at`, and implement reset.
- [X] T007 Create the public branding API in `backend/app/api/branding.py` per `contracts/branding-api.md`: `GET /api/branding`, `logo.png`, `icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`; register the router in `backend/app/main.py`; add `backend/tests/unit/test_branding_validation.py` and `backend/tests/integration/test_branding_public_api.py`.
- [X] T008 Run `alembic upgrade head` for `backend/alembic/versions/0006_branding.py` in the backend container and smoke-test the `backend/app/api/branding.py` public endpoints; confirm the default `Branding Profile` row and default icon URLs resolve.

**Checkpoint**: Dependencies, tokens, primitives, branding storage, default assets, and public branding reads are ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Shared client infrastructure and test scaffolding for every story.

**⚠️ CRITICAL**: Complete this phase before starting any user story.

- [X] T009 [P] Create `frontend/src/lib/brandingApi.ts` with types and fetch functions for the public branding contract (`GET /api/branding`, logo, icons, manifest URL).
- [X] T010 Create `frontend/src/lib/branding.tsx` with the `BrandingProvider`: fetch on mount, poll every 3 seconds with ETag/`If-None-Match`, refresh on tab focus/visibility, apply accent/dark-accent/contrast CSS variables, and expose the versioned logo URL; no customer data.
- [X] T011 [P] Create `frontend/tests/helpers.tsx` with a shared render helper that supplies `AuthProvider` and `BrandingProvider` and common mocks; the Dialog provider is added in US4.
- [X] T012 Add `frontend/tests/BrandingProvider.test.tsx` proving the default branding applies, a version change updates the CSS variables and logo within 5 seconds, and a 304 does not re-render the tree.

**Checkpoint**: Shared branding client and test harness are ready; user stories can begin in parallel.

---

## Phase 3: User Story 1 - Phone-first daily use with a Classic Warm layout (Priority: P1) 🎯 MVP

**Goal**: All existing pages share the Classic Warm design with a fixed mobile bottom bar and a responsive desktop shell.

**Independent Test**: Follow `quickstart.md` §1 on a phone and a desktop: sign in, reach every page, use the bottom bar, confirm no horizontal scroll at 320–430 px, 44 px targets, safe areas, dark mode, and unchanged permissions.

### Implementation for User Story 1

- [X] T013 [US1] Build `frontend/src/components/AppShell.tsx`, `TopBar.tsx`, `BottomNav.tsx`, and `MoreSheet.tsx`; wire the routes and providers in `frontend/src/App.tsx`; remove `AppNav.tsx`. Bottom navigation is Customers, Scan, Excel Sync, Status, More; More holds Users (admin), Branding (admin), Change password, Sign out, and the install hint, per `contracts/ui-shell.md`.
- [X] T014 [P] [US1] Restyle `frontend/src/pages/LoginPage.tsx` and `ChangePasswordPage.tsx`: warm card, large fields, show/hide password, clear errors, brand header.
- [X] T015 [P] [US1] Restyle `frontend/src/pages/CustomersPage.tsx` and `frontend/src/components/CustomerTable.tsx`: sticky search, phone cards, Load more, floating New customer, desktop table; keep the existing labels and empty state.
- [X] T016 [P] [US1] Restyle `frontend/src/pages/CustomerDetailPage.tsx`: hero header, notes card, document cards, and sticky Scan/Upload actions on phones.
- [X] T017 [P] [US1] Restyle `frontend/src/components/CustomerForm.tsx`, `UploadDropzone.tsx`, and `AttachmentList.tsx` for warm single-column forms, large tap targets, and card-style documents.
- [X] T018 [P] [US1] Restyle `frontend/src/pages/ExcelSyncPage.tsx` and components `ImportJobTable.tsx`/`ImportIssueList.tsx` as cards on phones (desktop tables allowed).
- [X] T019 [P] [US1] Restyle `frontend/src/pages/UsersPage.tsx` and components `UserTable.tsx`/`UserForm.tsx` as account cards with permission chips on phones.
- [X] T020 [P] [US1] Restyle `frontend/src/pages/StatusPage.tsx` and `frontend/src/components/CameraCheck.tsx` as warm status cards.
- [X] T021 [P] [US1] Rework `frontend/src/components/ScannerModal.tsx` into a full-screen camera with a bottom shutter and sticky Save, and enlarge the `CropEditor.tsx` handles; keep the 30 MB and one-PDF behaviour and the existing scan messages.
- [X] T022 [US1] Apply safe-area insets, 44×44 px targets, 16 px inputs, reduced-motion handling, and responsive/dark polish in `frontend/src/index.css` and the restyled components.
- [X] T023 [US1] Add `frontend/tests/AppShell.test.tsx` and `BottomNav.test.tsx`; update `CustomersPage.test.tsx`, `Attachments.test.tsx`, `ScannerModal.test.tsx`, `ExcelSyncPage.test.tsx`, `StatusPage.test.tsx`, and `UsersPage.test.tsx` for cards, nav, and the new wrappers while preserving existing text/labels.
- [ ] T024 [US1] Run `quickstart.md` §1 on an iPhone and a desktop; fix layout, navigation, permission, and dark-mode issues found.

**Checkpoint**: US1 is independently deliverable as the phone-first MVP with default branding.

---

## Phase 4: User Story 2 - Installable app on iPhone and Android (Priority: P2)

**Goal**: The system installs from Safari/Chrome, launches standalone with the current name and icon, and never shows cached customer data.

**Independent Test**: Follow `quickstart.md` §4 with default branding: install on iOS Safari and Android Chrome, launch standalone, confirm the name/icon, and confirm the unreachable state with the server stopped.

- [X] T025 [US2] Configure `frontend/vite.config.ts` with `VitePWA`: `manifest: false`, `generateSW`, `registerType: 'autoUpdate'`, SPA navigation fallback, and network-only `/api/*`, `/f/*`, `/healthz`, `/readyz`, per `contracts/pwa-manifest.md`.
- [X] T026 [US2] Add the dynamic `GET /api/branding/manifest.webmanifest` endpoint in `backend/app/api/branding.py` with versioned icon URLs, current accent/theme colours, `start_url`, scope, and display fields; add `backend/tests/integration/test_branding_manifest.py`.
- [X] T027 [P] [US2] Update `frontend/index.html`: `viewport-fit=cover`, manifest link to `/api/branding/manifest.webmanifest`, Apple touch icon, Apple standalone meta, theme colour, and a static favicon fallback.
- [X] T028 [P] [US2] Create `frontend/src/components/InstallHint.tsx` with the iOS Safari/Android Chrome install steps and the “remove and re-add after a logo change” note; render it from `frontend/src/pages/StatusPage.tsx`, and let US1's More sheet link to it.
- [X] T029 [US2] Add tests in `frontend/tests/PwaInstall.test.tsx` for the hint visibility and manifest link; assert the service-worker configuration excludes `/api`, `/f`, and the manifest from caching.
- [ ] T030 [US2] Install on an iPhone and an Android phone; verify standalone display, name, default icon, session/expiry handling, and the unreachable state; record the results in `specs/006-ui-pwa-branding/quickstart.md`.

**Checkpoint**: US2 is independently deliverable with the default branding.

---

## Phase 5: User Story 3 - Admin customizes the accent color and logo (Priority: P2)

**Goal**: An administrator changes the accent and uploads a logo; every session updates within 5 seconds and the logo becomes the home-screen icon after a re-add.

**Independent Test**: Follow `quickstart.md` §3: change the accent and logo, verify an already-open session updates within 5 seconds, reject invalid inputs, reset to default, restart the backend, and—after US2—remove/re-add the installed app to see the new icon.

### Implementation for User Story 3

- [X] T031 [US3] Implement admin `PUT /api/branding` (multipart) and `DELETE /api/branding` reset in `backend/app/api/branding.py` per `contracts/branding-api.md`, validating `data-model.md` `Branding Profile.accent_color`, `Branding Profile.logo_png`, `Branding Profile.icon_180`, `Branding Profile.icon_192`, `Branding Profile.icon_512`, and `Branding Profile.icon_maskable_512`; increment `Branding Profile.version`; set `Branding Profile.updated_by` and `Branding Profile.updated_at`; enforce `require_admin`.
- [X] T032 [US3] Add `backend/tests/integration/test_branding_admin_api.py` for admin-only access, low-contrast rejection, invalid PNG/dimensions, partial icon sets, version increments, reset, and ETag changes.
- [X] T033 [P] [US3] Create `frontend/src/lib/brandingIcons.ts` to rasterize PNG/JPEG/SVG into 180/192/512/maskable PNGs with safe-zone padding; add `frontend/tests/brandingIcons.test.ts`.
- [X] T034 [P] [US3] Create `frontend/src/lib/color.ts` with WCAG relative luminance, contrast, readable accent text, and the dark-accent derivation matching the backend; add `frontend/tests/color.test.ts`.
- [X] T035 [P] [US3] Extend `frontend/src/lib/brandingApi.ts` with multipart `saveBranding` and `resetBranding` for the admin contract; add tests in `frontend/tests/brandingApi.test.ts`.
- [X] T036 [US3] Build `frontend/src/pages/BrandingPage.tsx`: presets + colour value, live preview, logo upload, generated icon preview, save, reset, contrast warnings, validation messages, and the reinstall instruction per `contracts/branding-api.md` and `contracts/ui-shell.md`.
- [X] T037 [US3] Add the admin-only Branding route in `frontend/src/App.tsx` and the More entry in `frontend/src/components/MoreSheet.tsx` (the route is reachable directly before the shell exists); ensure standard users receive the backend refusal and see no entry.
- [X] T038 [US3] Wire immediate admin application of the save response and prove other sessions update within 5 seconds; add `frontend/tests/BrandingPage.test.tsx` and extend `BrandingProvider.test.tsx` with fake timers.
- [X] T039 [US3] Add tests for sign-in branding, invalid colour/logo, reset-to-default, and standard-user refusal across `frontend/tests/BrandingPage.test.tsx` and `frontend/tests/LoginPage.test.tsx`.
- [ ] T040 [US3] Run `quickstart.md` §3 on two devices; after US2, remove and re-add the installed app to confirm the custom home-screen icon; record the results.

**Checkpoint**: US3 delivers in-app branding and live updates independently; the custom home-screen icon check uses US2.

---

## Phase 6: User Story 4 - In-app sheets replace browser dialogs (Priority: P3)

**Goal**: Every confirmation, prompt, and alert is an accessible in-app sheet.

**Independent Test**: Follow `quickstart.md` §2: delete a customer, delete an attachment, and reset a password on a phone and desktop; confirm no browser dialog appears, cancel is safe, and keyboard/screen-reader behaviour is correct.

- [X] T041 [US4] Add `frontend/src/components/ui/Sheet.tsx` (Radix Dialog styled as a bottom sheet on phones and centred dialog on desktop) and `frontend/src/lib/dialog.tsx` with `DialogProvider`, `confirm`, `prompt`, and `toast`; mount the provider in `frontend/src/App.tsx`, per `contracts/ui-shell.md`.
- [X] T042 [P] [US4] Replace `window.confirm` in `frontend/src/components/AttachmentList.tsx`, `frontend/src/pages/CustomerDetailPage.tsx`, and `frontend/src/pages/UsersPage.tsx` with the `confirm` sheet.
- [X] T043 [P] [US4] Replace `window.prompt` and `window.alert` in `frontend/src/pages/UsersPage.tsx` with the `prompt` sheet and success toast.
- [X] T044 [US4] Add `frontend/tests/DialogProvider.test.tsx` for confirm/prompt/toast, focus entry/return, Escape, destructive styling, and the mobile/desktop sheet classes; update `frontend/tests/helpers.tsx` to include the Dialog provider.
- [ ] T045 [US4] Verify no `window.confirm`, `window.prompt`, or `window.alert` remains in `frontend/src`; run the keyboard and screen-reader checks from `quickstart.md` §2.

**Checkpoint**: US4 is independently deliverable and removes all browser dialogs.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Caching, documentation, performance, accessibility, backup, and regression close-out.

- [X] T046 [P] Update `frontend/nginx.conf` cache headers: `index.html` no-cache, hashed assets immutable, no caching of `/api` (Caddy handles API), and no interference with the dynamic manifest/icons.
- [X] T047 [P] Update `docs/RUNBOOK.md`, `docs/ADMIN-GUIDE.md`, `docs/STAFF-GUIDE.md`, and `docs/INSTALL.md` for the Classic Warm UI, PWA installation, branding administration, live updates, and the remove/re-add icon step.
- [X] T048 Add route-level lazy loading for Branding, Users, and Excel (keep Scanner lazy) in `frontend/src/App.tsx` and check the production bundle and first-load behaviour against SC-010.
- [ ] T049 Run the full validation: backend `pytest` and `ruff check`, frontend `npm run lint`, `npm run test`, `npm run build`, `scripts/tests/run-script-tests.ps1`, and `quickstart.md` §1–§6; fix all failures.
- [X] T050 [P] Verify `scripts/backup.ps1`/`scripts/restore.ps1` include the branding row, logo, icons, and version, and confirm the installed app caches no customer data; record the proof in `docs/evidence/branding-backup-proof.txt`.
- [ ] T051 [P] Run the accessibility audit from `specs/006-ui-pwa-branding/quickstart.md` §5: contrast in light/dark, 44 px targets, keyboard, screen reader, reduced motion, 320 px and landscape; fix issues.
- [X] T052 Run `tests/acceptance/` and `specs/006-ui-pwa-branding/quickstart.md` §6; confirm no critical/high regressions in sign-in, customers, attachments, scanning, links, Excel, permissions, or backup status.
- [X] T053 Review SC-001–SC-015 in `specs/006-ui-pwa-branding/spec.md` and record the outcome of each in `specs/006-ui-pwa-branding/quickstart.md` (or the task notes); list any deviation and its follow-up.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 first; T002, T004, and T005 can run in parallel; T003 follows T001; T006 follows T004; T007 follows T004 and T006; T008 closes the phase.
- **Foundational (Phase 2)**: T009 and T011 can run in parallel; T010 follows T009; T012 follows T010.
- **US1 (Phase 3)**: starts after Foundational; T013 wires the shell; T014–T021 can run in parallel; T022 follows the pages; T023 follows the pages; T024 closes the story.
- **US2 (Phase 4)**: starts after Foundational; T025, T026, T027, and T028 can run in parallel (T026 depends on the public branding API from T007); T029 follows T025–T028; T030 closes the story.
- **US3 (Phase 5)**: starts after Foundational and the public branding API; T031 first; T033, T034, and T035 can run in parallel; T036 follows T031/T033–T035; T037 and T038 follow T036; T039 follows the implementation; T040 closes the story.
- **US4 (Phase 6)**: starts after Foundational; T041 first; T042 and T043 can run in parallel; T044 follows; T045 closes the story.
- **Polish (Phase 7)**: after the delivered stories; T046, T047, T048, T050, and T051 can run in parallel; T049, T052, and T053 follow.

### User Story Dependencies

- **US1 (P1)**: independent after Foundational; the MVP.
- **US2 (P2)**: independent after Foundational; uses the default branding.
- **US3 (P2)**: independent after Foundational for in-app branding; its More entry uses the US1 shell, and the custom home-screen icon check also needs US2.
- **US4 (P3)**: independent after Foundational.

### Parallel Execution Examples

```text
# Setup
T002 tokens  |  T004 migration/model  |  T005 default assets
          (T001 first; T006 after T004; T007 after T004/T006)

# Foundational
T009 branding API client  |  T011 test helper
          (T010 after T009; T012 after T010)

# US1 pages
T014 auth screens | T015 customer list | T016 customer detail | T017 forms/uploads
T018 Excel | T019 Users | T020 Status | T021 Scanner
          (T013 first; T022/T023 after the pages)

# US2 install
T025 VitePWA config | T026 manifest endpoint | T027 head meta | T028 install hint

# US3 branding
T031 admin API | T033 icon generation | T034 colour maths | T035 admin API client
          (T036 after T031/T033–T035; T037/T038 after T036)

# US4 sheets
T042 replace confirms | T043 replace prompt/alert
          (T041 first; T044 after; T045 last)
```

## Implementation Strategy

### MVP First (User Story 1)

1. Complete Setup (T001–T008) and Foundational (T009–T012).
2. Complete US1 (T013–T024).
3. **STOP and VALIDATE**: `quickstart.md` §1 on iPhone and desktop; the default Classic Warm app is usable before branding or PWA work.

### Incremental Delivery

1. US1 → phone-first Classic Warm layout.
2. US2 → installable app with the default icon.
3. US3 → admin branding, live updates, custom home-screen icon after re-add.
4. US4 → accessible in-app sheets.
5. Polish → caching, docs, performance, accessibility, backup proof, regression and SC review.

### Notes

- Every task named above has a concrete file path or design document; tasks touching the same file run in order.
- Branding field constraints are cited from `data-model.md` in T004, T006, and T031.
- The home-screen icon change is intentionally a remove/re-add step; the Branding page and More must explain it.
- No customer data is cached by the service worker; `/api` remains network-only.
- Same-file tasks run in order: `frontend/src/App.tsx` (T013 → T037 → T041 → T048), `frontend/tests/helpers.tsx` (T011 → T044), and the US1 pages before T022.
