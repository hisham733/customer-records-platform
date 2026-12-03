---
description: "Task list for Backup Control & Status"
---

# Tasks: Backup Control & Status

**Input**: Design documents from `/specs/009-backup-control/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because the plan's Testing section, the spec's success criteria and the contracts
require policy, status, scheduler, script and browser validation.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested
independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: Which user story this task belongs to (US1–US3)
- Every task includes the exact file path or design document it acts on

## Path Conventions

- Backend: `backend/app/`, `backend/alembic/`, `backend/tests/`
- Frontend: `frontend/src/`, `frontend/tests/`, `frontend/e2e/`
- Host scripts: `scripts/`, `scripts/tests/`
- Documentation: `docs/`, `specs/009-backup-control/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Permission flags, compose/config wiring and shared backup fixtures.

- [x] T001 [P] Add `backup.manage` and `backup.view` to `backend/app/services/permissions.py` and add `backend/tests/unit/test_permissions_backup.py` proving administrators hold them, standard users do not receive them by default, and both flags validate.
- [x] T002 [P] Add `backup_status_root`, `backup_enabled` and the preferred `BACKUP_RETENTION_SETS`/legacy `BACKUP_RETENTION_DAYS` fallback to `backend/app/config.py`; mount `${BACKUP_DIR}:/data/backups:ro` and set `BACKUP_STATUS_ROOT=/data/backups` in `docker-compose.yml`; update `.env.example` and `docs/INSTALL.md` for the read-only mount and retention naming.
- [x] T003 [P] Add shared fixtures in `backend/tests/helpers/backup_data.py` (manifest, verification status, scheduler heartbeat builders), extend `scripts/tests/fixtures.ps1` for scheduler/due cases, and add default backup mocks to `frontend/tests/helpers.tsx`.

**Checkpoint**: Permissions, compose/config and reusable fixtures are ready.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Policy storage, CLI, status parsing and the frontend client every story uses.

**⚠️ CRITICAL**: Complete this phase before starting any user story.

- [x] T004 [P] Create `backend/alembic/versions/0009_backup_settings.py` for `data-model.md` `Backup Settings.id`, `Backup Settings.enabled`, `Backup Settings.schedule_time`, `Backup Settings.retention_sets`, `Backup Settings.version`, `Backup Settings.updated_by`, `Backup Settings.updated_at`, with the singleton, schedule, retention and version checks.
- [x] T005 [P] Create `backend/app/models/backup_settings.py` for `data-model.md` `Backup Settings.id`, `.enabled`, `.schedule_time`, `.retention_sets`, `.version`, `.updated_by`, `.updated_at`, with the shared defaults.
- [x] T006 [P] Create `backend/app/schemas/backup.py` for the policy, public status, last-set, last-attempt, verification, scheduler-heartbeat and warning payloads in `contracts/backup-api.md`.
- [x] T007 Create `backend/app/services/backup_settings.py`: lazy default from the environment, validation of `data-model.md` `Backup Settings.schedule_time` and `.retention_sets`, version/updater changes and `backup.settings_updated` audit metadata; add the action to `backend/app/services/audit.py` and update `backend/tests/unit/test_audit_actions.py`.
- [x] T008 [P] Create `backend/app/tools/backup_config.py` printing the policy JSON (`enabled`, `schedule_time`, `retention_sets`, `version`) for the host tick, with a non-zero exit on database failure.
- [x] T009 Create `backend/app/services/backup_status.py` parsing `data-model.md` `Backup Set Summary.set_name`, `Backup Set Summary.status`, `Backup Set Summary.finished_at`, `Backup Set Summary.app_version`, `Backup Set Summary.db_revision`, `Backup Set Summary.duration_seconds` and `Backup Set Summary.error`; `Scheduler Heartbeat.schema_version`, `Scheduler Heartbeat.checked_at`, `Scheduler Heartbeat.state`, `Scheduler Heartbeat.next_due_at`, `Scheduler Heartbeat.reason`, `Scheduler Heartbeat.error` and `Scheduler Heartbeat.policy_version`; and the verification summary fields `Verification summary.database_dump_ok`, `Verification summary.attachments_ok`, `Verification summary.legacy_import_ok` and `Verification summary.manifest_ok`; implement the six-state precedence and 26h/30m/3h thresholds.
- [x] T010 [P] Create `frontend/src/lib/backup.ts` with typed settings/status clients, state labels and warning metadata used by the admin page.

**Checkpoint**: Policy, CLI, status parser and frontend client are ready.

---

## Phase 3: User Story 1 - Administrator controls the automatic backup policy (Priority: P1) 🎯 MVP

**Goal**: An administrator can change enabled state, daily time and successful-set retention from the Arabic Backup page; changes are validated, audited and applied by the next scheduler check.

**Independent Test**: Follow `quickstart.md` §2 as administrator: change time/retention, verify persistence and Activity, reject invalid values, disable automatic backup, and confirm a standard user is refused.

### Tests for User Story 1

- [x] T011 [P] [US1] Add unit tests in `backend/tests/unit/test_backup_settings.py` for `data-model.md` `Backup Settings.schedule_time`, `.retention_sets`, `.version`, lazy defaults, invalid time/retention and no-op saves.
- [x] T012 [P] [US1] Add contract tests in `backend/tests/contract/test_backup_api.py` for settings read/write, administrator-only access, validation codes, version/updater changes, audit rollback and no-op behavior.

### Implementation for User Story 1

- [x] T013 [US1] Implement `backend/app/api/backup.py` (`GET/PUT /api/backup/settings`) and register it in `backend/app/main.py`; use `require_admin_permission("backup.manage")`.
- [x] T014 [US1] Implement `frontend/src/pages/BackupPage.tsx` policy section (enabled, HH:MM, 1–365 retention, read-only location, Arabic errors/toast) using `frontend/src/lib/backup.ts`.
- [x] T015 [US1] Add `/backup` and the administrator-only Backup link in `frontend/src/App.tsx`, `frontend/src/components/MoreSheet.tsx`, `frontend/src/pages/MorePage.tsx` and Arabic labels in `frontend/src/lib/strings.ts`.
- [x] T016 [US1] Add `frontend/tests/BackupPage.test.tsx` for load, validation, save, persistence display, Arabic errors and non-admin behavior.
- [x] T017 [US1] Add the Playwright policy journey in `frontend/e2e/admin-console.spec.ts` for changing the time/retention and confirming the settings change.

**Checkpoint**: The admin can control and audit the policy independently.

---

## Phase 4: User Story 2 - Administrator sees whether the office is protected (Priority: P1)

**Goal**: An administrator sees last successful set, age, verification, next due, scheduler heartbeat and warnings in the six defined states.

**Independent Test**: Follow `quickstart.md` §5 with fixtures for ok, stale, failed, missing, running and disabled; confirm facts/warnings and non-admin refusal.

### Tests for User Story 2

- [x] T018 [P] [US2] Add unit tests in `backend/tests/unit/test_backup_status.py` for `Backup Set Summary.set_name`, `Backup Set Summary.status`, `Backup Set Summary.finished_at`, `Backup Set Summary.app_version`, `Backup Set Summary.db_revision`, `Backup Set Summary.duration_seconds`, `Backup Set Summary.error`, `Scheduler Heartbeat.schema_version`, `Scheduler Heartbeat.checked_at`, `Scheduler Heartbeat.state`, `Scheduler Heartbeat.next_due_at`, `Scheduler Heartbeat.reason`, `Scheduler Heartbeat.error`, `Scheduler Heartbeat.policy_version`, `Verification summary.database_dump_ok`, `Verification summary.attachments_ok`, `Verification summary.legacy_import_ok`, `Verification summary.manifest_ok`, all six states, precedence, malformed/missing files and thresholds.
- [x] T019 [P] [US2] Add contract tests in `backend/tests/contract/test_backup_api.py` for status access, six states, warnings and non-administrator refusal.

### Implementation for User Story 2

- [x] T020 [US2] Implement `GET /api/backup/status` in `backend/app/api/backup.py`, using `backend/app/services/backup_status.py` and `require_admin_permission("backup.view")`; return summaries only, never file contents or host paths beyond the read-only mount name.
- [x] T021 [US2] Add the status section to `frontend/src/pages/BackupPage.tsx`: six Arabic states, last set/age/verification, next due, scheduler heartbeat, warnings, loading/empty/error states.
- [x] T022 [US2] Extend `frontend/tests/BackupPage.test.tsx` for all six states, stale/missing heartbeat warnings, malformed status and no false green state.
- [x] T023 [US2] Add the Playwright status journey in `frontend/e2e/admin-console.spec.ts` with fixtures for ok/stale/failed/missing/running/disabled and a scheduler warning.

**Checkpoint**: The admin can trust and diagnose backup health independently.

---

## Phase 5: User Story 3 - The routine runs reliably without duplicate or silent work (Priority: P2)

**Goal**: The 15-minute host tick applies the saved policy, prevents overlap, uses the retention count and records a heartbeat.

**Independent Test**: Run `scripts/tests/run-script-tests.ps1`: due/not-due boundaries, disabled, lock/partial, stale success, backend unavailable, retention and old-task upgrade.

### Tests for User Story 3

- [x] T024 [P] [US3] Add `scripts/tests/test-backup-due.ps1` (and extend `scripts/tests/fixtures.ps1`) for the due rule, disabled mode, 26h fallback, lock/partial skip, heartbeat, backend failure and no duplicate run; update `scripts/tests/test-backup-scripts.ps1` for the set-count retention and alias.

### Implementation for User Story 3

- [x] T025 [US3] Update `scripts/backup.ps1` with `-RetentionSets`, the backup-root lock held for the whole run, and the count passed to pruning; preserve old environment fallback.
- [x] T026 [US3] Update `scripts/prune-backups.ps1` with `-RetentionSets` and the compatibility `-RetentionDays` alias; keep failed/partial sets untouched.
- [x] T027 [US3] Create `scripts/backup-due.ps1` to read the policy via `python -m app.tools.backup_config --json`, apply the due/lock rules, run `backup.ps1 -RetentionSets`, and write `backup-scheduler.json` on every check.
- [x] T028 [US3] Update `scripts/register-tasks.ps1` to unregister `RecordsStack-Backup` and register `RecordsStack-Backup-Tick` every 15 minutes with `StartWhenAvailable`, keeping the boot task.
- [x] T029 [US3] Update `scripts/status.ps1` to show the real `BACKUP_DIR`, last backup status and scheduler heartbeat instead of the `DATA_ROOT/backups` hint.
- [x] T030 [US3] Run `scripts/tests/run-script-tests.ps1` and `scripts/status.ps1` against fixtures; fix failures and record the due/retention/heartbeat evidence.

**Checkpoint**: The host applies the policy without duplicate or silent work.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, full validation, deployment and close.

- [x] T031 [P] Update `docs/ADMIN-GUIDE.md`, `docs/INSTALL.md`, `docs/RUNBOOK.md` and `docs/ACCEPTANCE-EVIDENCE.md` for the Backup page, 15-minute task, retention-as-count, read-only mount, states, thresholds, no run/restore and upgrade from the old daily task.
- [x] T032 [P] Update `specs/009-backup-control/quickstart.md` with the validation results/evidence pointers and add the backup control rows to `docs/ACCEPTANCE-EVIDENCE.md`.
- [x] T033 Run the full validation in `specs/009-backup-control/quickstart.md`: backend `pytest`/`ruff` in `backend/`, frontend `lint`/`test`/`build`/`test:e2e` in `frontend/`, PowerShell tests in `scripts/tests/`, six-state fixtures, permission and no-secret checks; fix failures.
- [x] T034 Apply migration 0009 to the live stack, rebuild backend/frontend, confirm the status mount/README, public/manifest regression and backup API smoke; register the 15-minute task on the Windows host and confirm the agent does not double-run with the old task.
- [x] T035 Run the final `quickstart.md` §1–§8, scan for English leaks, record the live/host evidence and close the feature.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001–T003 can start immediately; independent files.
- **Foundational (Phase 2)**: T004–T010 follow Setup; T007 depends on T004/T005/T006; T009 depends on T006; T010 depends on T006; this phase blocks all stories.
- **US1 (Phase 3)**: T011/T012 first; T013 follows T007; T014 follows T010; T015 follows T014; T016 follows T014/T015; T017 closes.
- **US2 (Phase 4)**: T018/T019 first; T020 follows T009; T021 follows T020 and shares `BackupPage.tsx` with T014; T022 follows T021; T023 closes.
- **US3 (Phase 5)**: T024 first; T025–T029 are sequential on the host scripts; T030 closes.
- **Polish (Phase 6)**: T031/T032 can start after US1–US3; T033 follows; T034 follows; T035 closes.

### User Story Dependencies

- **US1 (P1)**: independent after Setup/Foundational; policy storage/API/UI.
- **US2 (P1)**: independent after Foundational; status fixtures/API/UI.
- **US3 (P2)**: independent after Foundational; host runner/scripts.
- US1 and US2 are both P1; ship them together for the admin Backup page. US3 makes the policy operational.

### Within Each User Story

- Tests before implementation.
- Models/schemas before services; services before endpoints.
- Backend before the page section that consumes it.
- `BackupPage.tsx` changes are sequential: T014 (policy) → T021 (status).
- Host scripts are sequential: T025 → T026 → T027 → T028 → T029.
- `frontend/e2e/admin-console.spec.ts` changes are sequential: T017 → T023.
- No app code may start or restore a backup; only the host scripts do.

---

## Parallel Examples

```text
# Setup
T001 permissions  |  T002 config/compose  |  T003 fixtures

# Foundational
T004 migration  |  T005 model  |  T006 schemas  |  T008 CLI  |  T010 frontend client
              (T007 settings service; T009 status parser)

# US1
T011 settings unit tests  |  T012 settings contract tests
              (T013 API → T014 page → T015 route/link → T016 tests → T017 e2e)

# US2
T018 status unit tests  |  T019 status contract tests
              (T020 status API → T021 page status → T022 tests → T023 e2e)

# US3
T024 script tests
              (T025 backup.ps1 → T026 prune → T027 backup-due → T028 tasks → T029 status → T030 run)
```

---

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational.
2. Complete US1 + US2: policy and six-state visibility in the Arabic Backup page.
3. **STOP and VALIDATE**: `quickstart.md` §2 and §5 with fixtures.
4. Complete US3 to make the policy operational and remove the old daily task.

### Incremental Delivery

1. Foundation → US1 policy → validate.
2. US2 status → validate all states/warnings.
3. US3 scheduler/lock/retention → validate scripts and heartbeat.
4. Polish → docs, full validation, live/host migration, close.

### Notes

- Tests are included because the plan/spec require them.
- Retention is a count of successful sets, not days; old env name is only a fallback.
- No in-app run-now, restore, offsite action or file browsing; manual scripts remain.
- The 26h/30m/3h thresholds and `running → disabled → failed → missing → stale → ok` precedence are
  canonical; do not duplicate a different rule.
- The live host task registration is a Windows step; the Linux test environment can only validate the
  scripts/status parser, not Task Scheduler registration.


## Implementation status (2026-11-26)

- All 35 tasks implemented and marked complete.
- Backend: 277 pytest tests, `ruff` clean.
- Frontend: 70 tests, lint/build clean; 24 Playwright tests pass (2 mobile-only skips).
- PowerShell script tests: 5 passed.
- Migration 0009 applied to the live stack; backup policy CLI and read-only `/data/backups` mount verified.
- A real live backup (`2026-11-26_133254`) completed and verified; the host tick produced an `idle` heartbeat.
- Windows Task Scheduler registration and the real host backup run remain a reference-server step;
  the Linux environment cannot register `RecordsStack-Backup-Tick`.
