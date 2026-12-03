---

description: "Task list for Phase 5 verification, QA, backup, and handover"
---

# Tasks: Verification, QA, Backup & Handover

**Input**: Design documents from `/specs/005-verification-qa-backup/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Included because `plan.md` requires script/CLI tests and the acceptance evidence is the
phase's deliverable. Tests are written before their implementation where practical.

**Organization**: Tasks are grouped by user story. Setup and Foundational phases carry no story label.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US4)
- Include exact file paths in descriptions

## Path Conventions

- Backend tools/tests: `backend/app/tools/`, `backend/tests/`
- Host scripts: `scripts/`, `scripts/tests/`
- Documentation: `docs/`, `docs/evidence/`
- Backup data: `data/backups/`, off-site removable drive

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the evidence, defect, handover, and script-test scaffolding

- [X] T001 Create the Phase 5 document skeletons `docs/ACCEPTANCE-EVIDENCE.md`, `docs/KNOWN-ISSUES.md`, `docs/ADMIN-GUIDE.md`, `docs/STAFF-GUIDE.md`, `docs/TRAINING-RECORD.md`, `docs/HANDOVER-RECORD.md`, `docs/RESTORE-DRILL-RECORD.md`, and `docs/evidence/.gitkeep`
- [X] T002 [P] Create `backend/app/tools/__init__.py` and `backend/tests/unit/test_reconcile_comparator.py` placeholder
- [X] T003 [P] Create the plain-PowerShell assertion runner `scripts/tests/run-script-tests.ps1` that discovers and runs `scripts/tests/test-*.ps1` and exits non-zero on any failure
- [X] T004 [P] Write `docs/evidence/README.md` explaining screenshot naming, retention, and that evidence containing real customer data stays in the office

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Evidence templates, backup pruning/verification scripts, and fixtures every story uses

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T005 [P] Fill `docs/ACCEPTANCE-EVIDENCE.md` with the columns and minimum coverage in contracts/acceptance-evidence.md, using data-model.md `Acceptance Evidence Sheet` fields (`ID`, `Criterion`, `Flow`, `Device`, `Version`, `Operator`, `Date`, `Result`, `Evidence`, `Notes`)
- [X] T006 [P] Fill `docs/KNOWN-ISSUES.md` with the data-model.md `Defect Record` columns (`ID`, `Severity`, `Flow`, `Impact`, `Owner`, `Workaround`, `Status`, `Evidence`) and the critical/high gate note
- [X] T007 [P] Create `scripts/tests/fixtures.ps1` generating synthetic backup sets with valid and failed manifests for prune/verify tests
- [X] T008 Implement `scripts/prune-backups.ps1` for the data-model.md `Backup Set` rules: keep the newest N successful sets, never delete failed or `.partial` sets, support `-DryRun`
- [X] T009 Update `scripts/backup.ps1` to call `scripts/prune-backups.ps1` instead of its embedded retention loop, preserving its existing manifest and atomic-rename behaviour
- [X] T010 [P] Write `scripts/tests/test-backup-scripts.ps1` proving 35 success sets prune to 30 and a failed set is never removed (must fail before T008/T009)
- [X] T011 Implement `scripts/verify-backup.ps1` writing `backup-status.json` per contracts/backup-status.schema.json, checking `database.dump_ok`, `attachments_ok`, `legacy_import_ok`, and `manifest_ok`
- [X] T012 [P] Write `scripts/tests/test-verify-backup.ps1` for an `ok` set, a corrupt dump, a missing file, and a missing manifest
- [X] T013 Extend `scripts/status.ps1` to print the latest `backup-status.json` result, timestamp, and set name without requiring raw logs
- [X] T014 [P] Add a contract check that the generated `backup-status.json` validates against `contracts/backup-status.schema.json`
- [X] T015 Run `scripts/tests/run-script-tests.ps1` and fix all failures before starting any user story

**Checkpoint**: Evidence templates and backup tooling are trustworthy.

---

## Phase 3: User Story 1 - Prove the Live System Works Before Handover (Priority: P1) 🎯 MVP

**Goal**: Automated and manual acceptance evidence for every critical flow and device.

**Independent Test**: Run the harness, complete the manual rows, and confirm no critical/high defect is
open.

### Tests / harness

- [X] T016 [P] [US1] Implement `scripts/run-acceptance.ps1` running the backend acceptance suite against the stack, writing `docs/evidence/automated-summary.txt` and exiting non-zero on failure
- [X] T017 [P] [US1] Add `scripts/update-evidence.ps1` to copy the automated summary rows into `docs/ACCEPTANCE-EVIDENCE.md` with date and app version
- [X] T018 [US1] Add the manual rows from contracts/acceptance-evidence.md to `docs/ACCEPTANCE-EVIDENCE.md` for device trust, scan, 30 MB, links, permissions, offline, backup, and restore

### Implementation / execution

- [X] T019 [P] [US1] Implement `scripts/record-defect.ps1` appending a `D-###` row to `docs/KNOWN-ISSUES.md` with the data-model.md `Defect Record` fields
- [ ] T020 [US1] Run `scripts/run-acceptance.ps1` on the reference stack and record the automated results
- [ ] T021 [US1] Run the Windows/Android/iOS first-visit trust checks and attach screenshots under `docs/evidence/`
- [ ] T022 [US1] Run the multi-page scan on Android Chrome and iOS Safari, attach screenshots under `docs/evidence/`, and record the device versions in `docs/ACCEPTANCE-EVIDENCE.md`
- [ ] T023 [US1] Run the 30 MB boundary (upload and scan), the spreadsheet link checks, and the `43 -- 6`→`43-6` / `44--6`→`44-6` normalization plus duplicate-rejection checks; record each result and an evidence path in `docs/ACCEPTANCE-EVIDENCE.md`
- [ ] T024 [US1] Run the permission matrix and the offline session on the reference network; record each result and evidence in `docs/ACCEPTANCE-EVIDENCE.md`
- [X] T025 [US1] Run the 8,000-customer performance checks, save the timings to `docs/evidence/performance.txt`, and record them in `docs/ACCEPTANCE-EVIDENCE.md` (local 8k synthetic rehearsal; re-confirm on the reference server)

**Checkpoint**: Every critical flow has evidence; defects are logged.

---

## Phase 4: User Story 2 - Load and Reconcile the Real Customer Dataset (Priority: P1)

**Goal**: Import the real workbook and prove zero unexplained differences with office decisions applied.

**Independent Test**: Run the reconciliation, fill the decision sheet, rerun, and reach zero unexplained
differences.

### Tests

- [X] T026 [P] [US2] Write `backend/tests/unit/test_reconcile_comparator.py` for matching, missing/extra, field mismatch, duplicate source, and conflict-decision status per data-model.md `Reconciliation Report`
- [X] T027 [P] [US2] Write `backend/tests/integration/test_reconcile_real_workbook.py` building a workbook, a test system, and asserting the CLI report sheets and counts

### Implementation

- [X] T028 [US2] Implement the comparator in `backend/app/tools/reconcile_compare.py` for data-model.md `Customers` sheet statuses and field comparisons
- [X] T029 [US2] Implement `backend/app/tools/reconcile_import.py` per contracts/reconciliation-report.md (source path, API session, `Summary`/`Customers`/`Decisions` sheets, exit codes)
- [ ] T030 [US2] Import the real workbook through Excel Sync, record created/updated/files/issues in `docs/evidence/import-issues.xlsx` and `docs/ACCEPTANCE-EVIDENCE.md`, then run the reconciliation against the real workbook and produce `docs/evidence/reconciliation-YYYY-MM-DD.xlsx`
- [X] T031 [P] [US2] Write `docs/RECONCILIATION-WORKFLOW.md` describing how the office fills `Decisions` (`merge`, `rename`, `keep`, `remove`) and how the builder applies them
- [ ] T032 [US2] Apply the office decisions through the normal UI/import, rerun reconciliation, and record the zero-unexplained result
- [ ] T033 [US2] Record the data-freeze window, final import, and any delta edits in `docs/HANDOVER-RECORD.md` notes

**Checkpoint**: The real data is proven against the source.

---

## Phase 5: User Story 3 - Protect the Data with Scheduled Backups and a Proven Restore (Priority: P1)

**Goal**: Trigger the scheduled backup, prove retention and failure visibility, copy off-site, and drill a
restore.

### Implementation

- [X] T034 [US3] Implement `scripts/offsite-copy.ps1` producing the data-model.md `Off-site Copy Record` (`copied_at`, `set_name`, `destination`, `files_copied`, `bytes_copied`, `dump_sha256`, `manifest_sha256`, `status`, `error`)
- [X] T035 [P] [US3] Write `scripts/tests/test-offsite-copy.ps1` for a valid copy, a missing destination, and insufficient space
- [X] T036 [US3] Add a backup version guard to `scripts/restore.ps1` that refuses a backup from a newer incompatible version, then implement `scripts/restore-drill.ps1` measuring time to healthy, comparing counts, hashing sampled documents, and writing `docs/RESTORE-DRILL-RECORD.md`; include a drill case asserting the refusal
- [X] T037 [P] [US3] Fill `docs/RESTORE-DRILL-RECORD.md` with the data-model.md `Restore Drill Record` fields and the 2-hour target

### Execution

- [ ] T038 [US3] Inspect the registered nightly task, trigger it, and run `scripts/verify-backup.ps1`; confirm `status.ps1` shows `ok`, and record the live-data and backup-drive paths to confirm they are separate devices
- [X] T039 [US3] Generate 35 synthetic sets with `scripts/tests/fixtures.ps1`, run the retention proof, and record the exact 30-kept result in `docs/evidence/retention-proof.txt` (via `scripts/retention-proof.ps1`)
- [ ] T040 [US3] Run the backup failure drill with a full or missing destination; record the visible failure in `backup-status.json` and `docs/ACCEPTANCE-EVIDENCE.md`, and confirm the last good set remains
- [ ] T041 [US3] Run the weekly off-site copy to the removable drive, verify `offsite-copy.json` and its hashes, and record the off-site location and date in `docs/ACCEPTANCE-EVIDENCE.md`
- [ ] T042 [US3] Run `scripts/restore-drill.ps1` with a successful set; record counts, sampled hashes, duration, and that the selected set is no more than 24 hours old (RPO)
- [ ] T043 [US3] Add the backup status, retention, failure, off-site, and restore results to `docs/ACCEPTANCE-EVIDENCE.md`

**Checkpoint**: Backup and restore are proven, recorded, and visible.

---

## Phase 6: User Story 4 - Hand Over with Documentation and Training (Priority: P2)

**Goal**: Complete guides, train the office, finalize the defect list, and sign the handover.

### Implementation

- [X] T044 [P] [US4] Write `docs/ADMIN-GUIDE.md` covering users, roles, nine permissions, lockout recovery, resets, last-admin rule, import jobs, backup and restore operations
- [X] T045 [P] [US4] Write `docs/STAFF-GUIDE.md` covering sign-in, forced change, customers, uploads, phone scan, links, and export/import basics
- [ ] T046 [US4] Deliver the training session and fill `docs/TRAINING-RECORD.md` with date, attendees, topics, and the one-admin/two-staff confirmation
- [ ] T047 [US4] Fill `docs/HANDOVER-RECORD.md` with the data-model.md `Handover Record` fields: date, participants, version, server address, both backup locations, evidence reference, accepted defects, and signatures
- [ ] T048 [US4] Finalize `docs/KNOWN-ISSUES.md`: zero open critical/high defects; every medium/low has a workaround and owner
- [ ] T049 [US4] Have the operator follow the runbook unaided for start, status, backup, and restore; record the walkthrough in `docs/TRAINING-RECORD.md`
- [ ] T050 [US4] Run the handover package checklist from contracts/handover-contents.md and record any missing item
- [ ] T051 [US4] Obtain the office manager's signature on `docs/HANDOVER-RECORD.md`

**Checkpoint**: The office can operate the system without the builder.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Final verification, scope guard, and evidence archiving

- [X] T052 Run `ruff check` and `pytest` in `backend/`, `npm run lint`, `npm run test`, `npm run build` in `frontend/`, and `scripts/tests/run-script-tests.ps1`; fix failures
- [X] T053 Verify the scope guard: no business-feature changes in the phase's diff, and any code fix is limited to a blocking defect recorded in `docs/KNOWN-ISSUES.md`
- [ ] T054 Check `docs/ACCEPTANCE-EVIDENCE.md` covers every SC-001–SC-017 and every critical flow with a result and evidence pointer
- [ ] T055 Archive the evidence, reconciliation report, backup status, off-site record, and restore drill record in `docs/evidence/` with a dated index
- [X] T056 Expand `docs/RUNBOOK.md` with the Phase 5 operations (`run-acceptance`, `verify-backup`, `prune-backups`, `offsite-copy`, `restore-drill`), their schedules, and cross-references to the evidence and backup status files
- [ ] T057 Produce the final handover copy of `docs/` and record completion in the evidence sheet

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies
- **Foundational (Phase 2)**: Depends on Setup — blocks every story
- **US1 (Phase 3)**: Depends on Foundational — evidence path (MVP)
- **US2 (Phase 4)**: Depends on Foundational; can run alongside US1 if the office supplies the workbook
- **US3 (Phase 5)**: Depends on Foundational; can run alongside US1/US2
- **US4 (Phase 6)**: Needs the results of US1–US3
- **Polish (Phase 7)**: Depends on all delivered stories

### User Story Dependencies

- **US1 (P1)**: Independent after Foundational — acceptance evidence
- **US2 (P1)**: Independent after Foundational — needs the real workbook and a running system
- **US3 (P1)**: Independent after Foundational — needs a successful backup set
- **US4 (P2)**: Needs US1–US3 evidence and any defect decisions

### Within Each User Story

- Harness/script tests before implementation where the script is new
- Run the checks, then record evidence; never record a pass without a pointer
- Defects are recorded immediately and linked from the failing row

### Parallel Opportunities

- Setup T002–T004
- Foundational T005–T007, T010, T012, T014
- US1 T016/T017, T019
- US2 T026/T027, T031
- US3 T035, T037
- US4 T044–T047 are separate files

---

## Parallel Example: Foundational

```bash
Task: "Fill docs/ACCEPTANCE-EVIDENCE.md"
Task: "Fill docs/KNOWN-ISSUES.md"
Task: "Create scripts/tests/fixtures.ps1"
Task: "Write scripts/tests/test-verify-backup.ps1"
```

## Parallel Example: User Story 4 documents

```bash
Task: "Write docs/ADMIN-GUIDE.md"
Task: "Write docs/STAFF-GUIDE.md"
Task: "Fill docs/HANDOVER-RECORD.md"
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Setup T001–T004
2. Foundational T005–T015
3. US1 T016–T025
4. **STOP and VALIDATE**: automated + manual evidence complete and defects logged

### Incremental Delivery

1. US1 → acceptance evidence
2. US2 → real-data reconciliation to zero differences
3. US3 → backup/retention/off-site/restore proof
4. US4 → guides, training, sign-off
5. Polish → final checks and archive

### Scope Guard

No business features in this phase. Any code change must fix a blocking defect, follow change control,
and be recorded in `docs/KNOWN-ISSUES.md`.

---

## Notes

- `[P]` means different files with no dependency on unfinished tasks
- Evidence must point to a real file; a pass without a pointer is invalid
- Never store real customer evidence outside the office
- Backup scripts must never delete a successful set outside retention
- Same-file tasks run in order (evidence sheet, `backup.ps1`, reconcile CLI test)
