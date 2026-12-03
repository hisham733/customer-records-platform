---

description: "Task list for Phase 2 users, permissions, and house-number identity"
---

# Tasks: Users, Permissions & House-Number Identity

**Input**: Design documents from `/specs/002-users-permissions-house-numbers/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because `plan.md` defines a mandatory test strategy and the constitution requires
verifiable authorization. Contract and integration tests are written before their implementation.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested
independently. Setup and Foundational phases carry no story label.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Include exact file paths in descriptions

## Path Conventions

- Backend: `backend/app/`, `backend/tests/`, `backend/alembic/`
- Frontend: `frontend/src/`, `frontend/tests/`
- Acceptance: `tests/acceptance/`
- Docs: `docs/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, configuration keys, and directories shared by every story

- [X] T001 Add `argon2-cffi` to the backend runtime dependencies in `backend/pyproject.toml` with the version range from research D3
- [X] T002 [P] Add `react-router-dom` to the frontend dependencies in `frontend/package.json`
- [X] T003 [P] Extend `backend/app/config.py` with `session_cookie_name` (default `records_session`), `session_idle_minutes` (30), `session_max_hours` (12), `password_min_length` (12), `lockout_threshold` (5), `lockout_minutes` (15), `cookie_secure` (true), `initial_admin_username`, `initial_admin_password`, `initial_admin_full_name`
- [X] T004 [P] Add the new keys from T003 to `.env.example` and set `APP_VERSION=0.2.0`
- [X] T005 [P] Pass the new auth settings to the `backend` and `preflight` services in `docker-compose.yml` from the environment
- [X] T006 Create `backend/app/auth/__init__.py` and `backend/app/schemas/__init__.py` package skeletons

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Models, migration, session/permission core, bootstrap, and frontend auth shell that every
story depends on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T007 Create `backend/app/models/user.py` with the full `users` shape and constraints in data-model.md `users.id`, `users.username`, `users.full_name`, `users.password_hash`, `users.role`, `users.permissions`, `users.is_active`, `users.must_change_password`, `users.failed_login_count`, `users.locked_until`, `users.password_changed_at`, `users.created_by`, `users.updated_by`
- [X] T008 [P] Create `backend/app/models/session.py` per data-model.md `sessions.user_id`, `sessions.token_hash`, `sessions.last_seen_at`, `sessions.expires_at` with the cascade on user deletion
- [X] T009 [P] Create `backend/app/models/customer.py` per data-model.md `customers.canonical_house_number`, `customers.raw_house_number`, `customers.house_number_sort_key`, `customers.full_name`, `customers.notes`, `customers.extra_fields`, `customers.created_by`
- [X] T010 Create `backend/alembic/versions/0002_users_sessions_customers.py` with the three tables and the indexes `ux_users_username_lower`, `ix_users_role_active`, `ix_users_created_at`, `uq_customers_canonical_house_number`, and `ix_customers_house_number_sort_key` per the data-model.md migration section; the `system_probe` drop moves to US4 (T056)
- [X] T011 [P] Implement Argon2id hashing and verification in `backend/app/auth/passwords.py` for data-model.md `users.password_hash` using the parameters in research D3
- [X] T012 [P] Implement the error envelope and exception classes in `backend/app/schemas/errors.py` per contracts/error-codes.md
- [X] T013 [P] Implement permission constants, canonical ordering, unknown-flag rejection, and view auto-grants in `backend/app/services/permissions.py` per contracts/permissions-matrix.md and FR-025
- [X] T014 Implement session creation, hashed-token lookup, `last_seen_at` update, idle/absolute expiry, and revocation in `backend/app/auth/sessions.py` for data-model.md `sessions.token_hash`, `sessions.last_seen_at`, `sessions.expires_at`
- [X] T015 Implement `get_current_user`, `require_permission(flag)`, and `require_admin` in `backend/app/auth/dependencies.py` using T014, T012, and T013 (FR-010, FR-011, FR-020)
- [X] T016 [P] Implement the origin-check middleware for unsafe methods in `backend/app/auth/csrf.py` per research D4
- [X] T017 Implement the idempotent bootstrap administrator in `backend/app/auth/bootstrap.py` for data-model.md `users.role`, `users.password_hash`, `users.must_change_password`, `users.is_active` per research D9 and FR-013
- [X] T018 Wire middleware, exception handlers, and the status router into `backend/app/main.py`; leave auth and user routers for their story phases
- [X] T019 Update `backend/entrypoint.sh` to run `python -m app.auth.bootstrap` after `alembic upgrade head` and before uvicorn
- [X] T020 [P] Implement the session context provider in `frontend/src/lib/auth.tsx` (load `me`, sign-in/out state, forced-change routing)
- [X] T021 [P] Extend `frontend/src/lib/api.ts` with auth/user calls and shared 401/403 handling that reads the `code` field
- [X] T022 [P] Create `frontend/src/components/ProtectedRoute.tsx` that redirects unauthenticated users to `/login` and blocked users to the password-change screen
- [X] T023 Replace `frontend/src/App.tsx` with a router mounting `/login`, `/` inside `ProtectedRoute`, and `/users` (pages added in later phases)
- [X] T024 [P] Write `backend/tests/unit/test_passwords.py` asserting hash != password, verify success/failure, and rehash detection
- [X] T025 [P] Write `backend/tests/unit/test_permission_normalization.py` for unknown flags, de-duplication, canonical order, and every auto-view rule in contracts/permissions-matrix.md
- [X] T026 [P] Write `backend/tests/unit/test_session_expiry.py` for idle expiry, absolute expiry, and valid-session boundaries
- [X] T027 Extend `backend/tests/conftest.py` with a Postgres-backed session fixture, transaction rollback per test, and `requires_db` gating

**Checkpoint**: Schema, sessions, permissions, bootstrap, and frontend auth shell are ready.

---

## Phase 3: User Story 1 - Staff Sign In Securely (Priority: P1) 🎯 MVP

**Goal**: Username/password sign-in with bounded sessions, lockout, forced change, and sign-out.

**Independent Test**: Sign in, use the status page, sign out, fail five times, and confirm each outcome
through the HTTP contract.

### Tests for User Story 1

- [X] T028 [P] [US1] Write `backend/tests/contract/test_auth_api.py` covering login/logout/me/change-password and every code in contracts/error-codes.md, including recovery after the lockout window elapses (must fail before T029–T031)
- [X] T029 [P] [US1] Write `backend/tests/integration/test_sessions.py` for idle timeout, absolute expiry, sign-out revocation, and self-change keeping the current session while removing others

### Implementation for User Story 1

- [X] T030 [US1] Implement account authentication, consecutive-failure counting, and lockout in `backend/app/auth/authentication.py` for data-model.md `users.failed_login_count` and `users.locked_until` (FR-003, FR-004)
- [X] T031 [US1] Implement `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, and `POST /api/auth/change-password` in `backend/app/api/auth.py` per contracts/http-auth.md
- [X] T032 [US1] Register the auth router in `backend/app/main.py`
- [X] T033 [P] [US1] Build `frontend/src/pages/LoginPage.tsx` with generic failure messaging and lockout messaging from `context.locked_until`
- [X] T034 [US1] Build `frontend/src/pages/ChangePasswordPage.tsx` for the forced and voluntary change flows, including the current-session-kept rule
- [X] T035 [US1] Add sign-out and session-expiry handling to `frontend/src/lib/auth.tsx` so an expired session returns to `/login` with the current path remembered
- [X] T036 [P] [US1] Write `frontend/tests/LoginPage.test.tsx` covering success, invalid credentials, lockout, and the generic-message rule, plus a test that `/` redirects to `/login` when unauthenticated

**Checkpoint**: US1 alone delivers an accountable sign-in boundary.

---

## Phase 4: User Story 2 - Admin Controls Who Can Do What (Priority: P1)

**Goal**: Administrators create and edit accounts, set roles and permissions, and the backend enforces
the effective permission set.

**Independent Test**: Create a viewer-only account, confirm viewing works and writes are refused with
the missing permission named; change the grant and confirm it applies without sign-out.

### Tests for User Story 2

- [X] T037 [P] [US2] Write `backend/tests/contract/test_users_api.py` for list/create/patch/delete/reset-password and the admin-only rule in contracts/http-users.md (must fail before T038–T040)
- [X] T038 [P] [US2] Write `backend/tests/integration/test_permission_enforcement.py` proving `require_permission` refuses missing grants, names them, that auto-view grants apply on write, that a new standard user starts with `permissions = []`, and that a grant made while signed in is effective on the next request within 5 s without sign-out

### Implementation for User Story 2

- [X] T039 [US2] Implement account create/update/delete/reset-password and permission normalization in `backend/app/services/users.py` for data-model.md `users.username` (3–50, allowed characters, case-insensitive uniqueness), `users.role`, `users.permissions`, `users.is_active`, `users.must_change_password`, `users.created_by`, `users.updated_by`; new `user`-role accounts default to `permissions = []` unless a normalized set is supplied
- [X] T040 [US2] Implement `GET/POST/PATCH/DELETE /api/users` and `POST /api/users/{id}/reset-password` in `backend/app/api/users.py` per contracts/http-users.md
- [X] T041 [US2] Register the users router behind `require_admin` in `backend/app/main.py`
- [X] T042 [P] [US2] Build `frontend/src/components/UserTable.tsx` showing role, active state, and effective permissions
- [X] T043 [US2] Build `frontend/src/components/UserForm.tsx` for create/edit with the nine permission checkboxes and server-returned effective set
- [X] T044 [US2] Build `frontend/src/pages/UsersPage.tsx` wiring the table and form, admin-only
- [X] T045 [P] [US2] Write `frontend/tests/UsersPage.test.tsx` for the standard-user refusal and the auto-view display

**Checkpoint**: US1 and US2 both work; permissions are enforced backend-side.

---

## Phase 5: User Story 3 - House Numbers Identify Customers Uniquely (Priority: P1)

**Goal**: Preserved raw house numbers, canonical normalization, uniqueness, duplicate reporting, and
natural ordering.

**Independent Test**: Run the normalization table and the 8,000-record service-level integration tests;
confirm one identity per spelling variant and correct natural order.

### Tests for User Story 3

- [X] T046 [P] [US3] Write `backend/tests/unit/test_house_number.py` with the constitution table (`43 -- 6`, `43-6`, `43 - 6`, `44--6`, whitespace, hyphen-only, empty) and raw-preservation assertions
- [X] T047 [P] [US3] Write `backend/tests/unit/test_house_number_sort_key.py` for numeric bases, sub-segments, missing segments, and non-numeric bases per research D12
- [X] T048 [P] [US3] Write `backend/tests/integration/test_customer_identity.py` for the database unique guard, duplicate naming via `data-model.md customers.canonical_house_number`, and `customers.raw_house_number` preservation
- [X] T049 [P] [US3] Write `backend/tests/integration/test_scale_8000.py` using `backend/tests/helpers/scale_data.py` to generate 8,000 records and assert SC-013 plus indexed natural order

### Implementation for User Story 3

- [X] T050 [US3] Implement `normalize_house_number`, validation, and `house_number_sort_key` in `backend/app/services/house_number.py` per FR-015, FR-018, FR-019 and data-model.md `customers.house_number_sort_key`
- [X] T051 [US3] Implement customer create/update and duplicate reporting in `backend/app/services/customers.py` for data-model.md `customers.canonical_house_number`, `customers.raw_house_number`, `customers.house_number_sort_key`, `customers.full_name`, `customers.notes`, `customers.extra_fields`
- [X] T052 [P] [US3] Create `backend/tests/helpers/scale_data.py` generating legacy-shaped house numbers and names for the scale test

**Checkpoint**: US3 is proven without exposing customer HTTP routes; Phase 3 builds on the service.

---

## Phase 6: User Story 4 - Close the Temporary Phase 1 Access Gap (Priority: P2)

**Goal**: Status requires a session; probe endpoints, table, and UI are gone.

**Independent Test**: Unauthenticated status and probe requests are refused; a signed-in user sees the
status page.

### Tests for User Story 4

- [X] T053 [P] [US4] Write `backend/tests/contract/test_status_auth.py` asserting 401 for unauthenticated `/api/status`, 200 for authenticated, and 404 for every probe path
- [X] T054 [P] [US4] Write `tests/acceptance/test_upgrade_from_phase1.py` migrating from `0001` with a probe row present and asserting the table is dropped and bootstrap produces a forced-change administrator

### Implementation for User Story 4

- [X] T055 [US4] Apply `require_authenticated` to `GET /api/status` in `backend/app/api/status.py` per contracts/permissions-matrix.md
- [X] T056 [US4] Create `backend/alembic/versions/0003_drop_system_probe.py` dropping `system_probe`; delete `backend/app/api/probe.py`, `backend/app/models/system_probe.py`, and the probe contract tests; remove the router from `backend/app/main.py`
- [X] T057 [US4] Delete `frontend/src/components/ProbePanel.tsx` and every probe reference from `frontend/src/pages/StatusPage.tsx`
- [X] T058 [US4] Update `docs/RUNBOOK.md` sections 4–5 to require sign-in for status and to state that the probe is retired

**Checkpoint**: No unauthenticated business or diagnostic write path remains.

---

## Phase 7: User Story 5 - Administration Cannot Lock the Office Out (Priority: P2)

**Goal**: The last active administrator cannot be removed, and the bootstrap administrator must change
the password before doing anything else.

**Independent Test**: With one active administrator, refuse deactivate/demote/delete; sign in with the
bootstrap account and confirm only the change-password action is allowed.

### Tests for User Story 5

- [X] T059 [P] [US5] Write `backend/tests/integration/test_last_admin.py` for deactivate, demote, and delete against the final active administrator, including a concurrent-two-admin race
- [X] T060 [P] [US5] Write `backend/tests/integration/test_forced_password_change.py` asserting every endpoint except me/logout/change-password returns `password_change_required`
- [X] T061 [P] [US5] Write `backend/tests/integration/test_session_revocation.py` for deactivation, admin reset, and self-change session outcomes

### Implementation for User Story 5

- [X] T062 [US5] Add the last-administrator guard with `SELECT ... FOR UPDATE` over `data-model.md users.role` and `users.is_active` to `backend/app/services/users.py` per research D10 (FR-014)
- [X] T063 [US5] Enforce the `must_change_password` gate in `backend/app/auth/dependencies.py` for `data-model.md users.must_change_password` (FR-013)

**Checkpoint**: All five stories are independently functional; the office cannot be locked out.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Navigation, logging safety, documentation, full verification

- [X] T064 [P] Add `frontend/src/components/AppNav.tsx` with status/users links, the signed-in identity, and sign-out; mount it from `frontend/src/App.tsx`
- [X] T065 [P] Add a log-safety test `backend/tests/unit/test_log_redaction.py` asserting passwords, hashes, and tokens never appear in log records
- [X] T066 [P] Complete `docs/RUNBOOK.md` with pre-upgrade backup, account lifecycle, lockout recovery, password reset, last-admin rule, and an SC-001–SC-014 evidence table
- [X] T067 Add `tests/acceptance/test_auth_permissions.py` driving the running stack through sign-in, the permission matrix, auto-view, a grant made mid-session taking effect on the next request within 5 seconds (measured from the grant response to the next successful request), lockout and recovery using a short `LOCKOUT_MINUTES`, and probe retirement; extend `tests/acceptance/helpers.py` with cookie-aware requests
- [X] T068 Run `ruff check` and `pytest` in `backend/`, and `npm run lint`, `npm run test`, and `npm run build` in `frontend/`; fix all failures
- [ ] T069 Execute `specs/002-users-permissions-house-numbers/quickstart.md` on the reference Windows host and record results against each SC, measuring SC-001 and SC-012 with a wall-clock stopwatch and recording the values in the evidence table
- [X] T070 Verify the constitution gates: no unauthenticated business write path, canonical house-number uniqueness enforced by the database, raw values preserved, and no probe remnants in `backend/app/` or `frontend/src/`

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup — blocks every story
- **US1 (Phase 3)**: Depends on Foundational — delivers the MVP sign-in boundary
- **US2 (Phase 4)**: Depends on Foundational and US1 (needs an admin session)
- **US3 (Phase 5)**: Depends on Foundational; independent of US1/US2 (service-level only)
- **US4 (Phase 6)**: Depends on Foundational and US1's auth dependency
- **US5 (Phase 7)**: Depends on Foundational, US1 (password change), and US2 (users service)
- **Polish (Phase 8)**: Depends on all delivered stories

### User Story Dependencies

- **US1 (P1)**: Independent after Foundational — MVP
- **US2 (P1)**: Needs US1 to obtain an administrator session
- **US3 (P1)**: Independent after Foundational — can run in parallel with US1/US2
- **US4 (P2)**: Needs the authentication dependency from Foundational/US1
- **US5 (P2)**: Needs US1 and US2

### Within Each User Story

- Tests first (they must fail before implementation)
- Services and auth core before endpoints; endpoints before UI
- Story checkpoint verified before the next priority

### Parallel Opportunities

- Setup T002–T005 run in parallel after T001 decisions
- Foundational `[P]` tasks T008, T009, T011–T013, T016, T020–T022, T024–T026 can run in parallel once models and config exist
- US1 test T028/T029 and frontend T033/T036 can run in parallel
- US3 is fully parallel with US1/US2 after Foundational
- US5 tests T059–T061 can run in parallel; implementation T062/T063 touches separate files
- Polish T064–T066 are independent files

---

## Parallel Example: User Story 3

```bash
Task: "Write backend/tests/unit/test_house_number.py"
Task: "Write backend/tests/unit/test_house_number_sort_key.py"
Task: "Write backend/tests/integration/test_customer_identity.py"
Task: "Write backend/tests/integration/test_scale_8000.py"
```

## Parallel Example: Foundational

```bash
Task: "Create backend/app/models/session.py"
Task: "Create backend/app/models/customer.py"
Task: "Implement backend/app/auth/passwords.py"
Task: "Implement backend/app/services/permissions.py"
Task: "Create frontend/src/components/ProtectedRoute.tsx"
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Setup T001–T006
2. Foundational T007–T027
3. US1 T028–T036
4. **STOP and VALIDATE**: run `backend/tests/contract/test_auth_api.py` and the quickstart sign-in steps

### Incremental Delivery

1. Foundational + US1 → accountable sign-in (MVP)
2. US2 → admin-managed accounts and enforced permissions
3. US3 → house-number identity ready for Phase 3
4. US4 → Phase 1 diagnostic gap closed
5. US5 → lock-out safeguards
6. Polish → navigation, evidence, full verification

### Scope Guard

Do not add customer, attachment, Excel, or import HTTP endpoints in this phase. If a task needs one,
it belongs to Phase 3 or 4.

---

## Notes

- `[P]` means different files with no dependency on unfinished tasks
- Tests include the refusal path because authorization is the phase's main risk
- All constrained fields cite `data-model.md` and their exact entity field in the implementing task
- Do not log passwords, hashes, tokens, or cookie values
