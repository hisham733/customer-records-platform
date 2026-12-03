# Research: Verification, QA, Backup & Handover

**Feature**: `005-verification-qa-backup` | **Date**: 2026-11-24

All spec clarifications were resolved before planning. These are the Phase 5 decisions and rejected
alternatives.

## D1. Acceptance evidence model

**Decision**: One Markdown evidence sheet plus an evidence folder. Each row has an ID, the criterion,
the flow, the device and version, the operator, the date, the result (`pass`, `fail`, `accepted
workaround`, `not applicable`), and a pointer to a screenshot, report, or log. Automated acceptance
results are copied into the same sheet; manual phone/Excel/sign-in checks are filled in by the operator.
A simple PowerShell harness runs the automated suite and opens the sheet for the manual rows.

**Rationale**: The office reads and signs one document; screenshots and reports stay together; the
format works without any extra system to maintain.

**Alternatives considered**: A test-management tool (new service and accounts); raw pytest output
(not readable by the office); a spreadsheet (harder to keep next to the repository docs).

## D2. Reconciliation source and comparison path

**Decision**: A backend CLI, `python -m app.tools.reconcile_import`, reads the office workbook from a
read-only path (for example under the legacy mount), calls the running system's own HTTP API as an
administrator, and writes an `.xlsx` report. It compares source rows with system customers and
attachments on canonical and entered house number, name, notes, additional columns, and document count.
It never writes to the database.

**Rationale**: Comparing through the product API proves the data the office will actually see, and it
reuses the product's own normalization and pagination. Reading the source workbook independently proves
the import rather than a re-export.

**Alternatives considered**: Direct database comparison (skips serialization and API correctness);
re-export comparison (circular); writing reconciliation rows into the database (pollutes production).

## D3. Difference taxonomy and conflict decisions

**Decision**: The report classifies each source row as `matched`, `missing_in_system`,
`extra_in_system`, `field_mismatch`, `duplicate_source`, or `conflict_decision_required`. The report
carries a `Decisions` sheet where the office records `merge`, `rename`, `keep`, or `remove` for each
conflict; the builder applies the decision through the normal UI/import, then re-runs reconciliation.
Sign-off requires zero unexplained rows.

**Rationale**: Separates technical differences from business decisions, matches the clarified ownership
(office decides), and produces a re-runnable proof.

**Alternatives considered**: Automatic conflict resolution (office must own resident decisions);
free-text notes (not machine-checkable).

## D4. Backup verification and visible status

**Decision**: `scripts/verify-backup.ps1` selects the newest successful set, checks the manifest, checks
the database dump with `pg_restore --list`, counts and sizes the attachment and legacy trees against the
manifest, and writes `backup-status.json` with the set name, time, counts, result, and any error.
`scripts/status.ps1` prints that status. A failed verification sets a failure status without deleting
anything.

**Rationale**: Catches the failure modes the office cares about (missing file, corrupt dump, wrong
counts) and makes the answer visible in the tool the operator already uses.

**Alternatives considered**: Restoring on every verification (too slow); reading raw logs (not
operator-friendly); no verification (a manifest can claim success while files are missing).

## D5. Retention and the 30-set proof

**Decision**: Extract the retention/prune rules into `scripts/prune-backups.ps1` and call it from the
backup flow. Verification creates 35 synthetic sets with success manifests, runs the prune, and asserts
exactly the newest 30 successful sets remain and failed sets are untouched. The scheduled task
registration is inspected and the scheduled command is triggered once for a complete real set.

**Rationale**: Matches the clarified decision to avoid a 30-night wait while still proving the prune
logic and the registered task.

**Alternatives considered**: 30 real nights (handover delay); trusting the embedded loop (untested).

## D6. Off-site weekly copy

**Decision**: `scripts/offsite-copy.ps1 -Destination <drive>` copies the newest successful set with
`robocopy`, verifies file count and total size against the manifest, hashes the database dump and
manifest, and writes `offsite-copy.json` with date, set, destination, hashes, and result. The weekly
rotation is a scheduled task; the operator takes the removable drive off-site and records the date in
the handover evidence.

**Rationale**: Gives a second copy outside the server room with a simple, checkable operation.

**Alternatives considered**: Network share only (still on-site and adds infrastructure); cloud upload
(internet dependency); no off-site (single point of loss).

## D7. Restore drill

**Decision**: `scripts/restore-drill.ps1` runs the existing restore, measures start-to-healthy time,
compares customer/attachment counts before and after, and hashes a sample of restored documents
against the backup copies. It writes a drill record with the set, times, counts, sample results, and
operator. A mismatched or over-target drill fails.

**Rationale**: A restore is only proven by doing it; the record gives the office and the builder the
same evidence.

**Alternatives considered**: Restore to a scratch server (out of scope); count-only checks (miss
corrupt files).

## D8. Defect severity and register

**Decision**: A Markdown register with IDs, severity (`critical`, `high`, `medium`, `low`), flow, impact,
owner, workaround, status, and resolution. Critical and high block sign-off; medium and low are
accepted with a workaround and owner. `scripts/record-defect.ps1` appends a row.

**Rationale**: Matches the clarified gate, is readable, and keeps a permanent record.

**Alternatives considered**: Issue tracker (out of scope); free-form notes (not auditable).

## D9. Device matrix and manual checks

**Decision**: Windows Chrome or Edge, Android Chrome on Android 10+, iOS Safari on iOS 15+. Each manual
row records the exact browser/OS version and a screenshot. Device trust (Phase 1 CA) is part of the
first-visit check.

**Rationale**: Covers the three real client classes while keeping the matrix small enough to run in a
day.

**Alternatives considered**: A larger browser matrix (time cost without business value); emulators only
(does not test the real camera).

## D10. Data freeze and final import

**Decision**: The final migration runs inside an announced freeze. Edits made after the final
reconciliation run are captured as a short delta list and re-applied or accepted before sign-off. The
freeze is recorded in the handover note with start and end times.

**Rationale**: Prevents the reconciliation from going stale and gives a clean cut-over point.

**Alternatives considered**: Import while staff edit (differences become ambiguous); long freeze (office
disruption).

## D11. Handover package

**Decision**: `docs/RUNBOOK.md` (extended), `docs/ADMIN-GUIDE.md`, `docs/STAFF-GUIDE.md`,
`docs/KNOWN-ISSUES.md`, `docs/ACCEPTANCE-EVIDENCE.md`, `docs/TRAINING-RECORD.md`, and
`docs/HANDOVER-RECORD.md`. Sign-off records date, participants, version, server address, both backup
locations, and signatures.

**Rationale**: Matches the office's file-based working style and gives each audience one document.

**Alternatives considered**: A wiki (needs a server); a single huge manual (hard for staff).

## D12. Verification scope guard

**Decision**: Phase 5 adds no business features. Any fix is limited to blocking defects and follows the
constitution's change process; medium/low defects are recorded, not expanded into refactors.

**Rationale**: Keeps the phase focused on proving and handing over what was built.

**Alternatives considered**: General polishing (scope creep); re-implementing flows during testing
(uncontrolled change).
