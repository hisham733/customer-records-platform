# Implementation Plan: Verification, QA, Backup & Handover

**Branch**: `005-verification-qa-backup` | **Date**: 2026-11-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-verification-qa-backup/spec.md`

## Summary

Deliver the operational proof and handover package for Phases 1–4: a repeatable acceptance harness that
records evidence, an independent reconciliation of the real ~8,000-customer workbook against the system
with an office-decision conflict workflow, verified backup/retention/off-site rotation with visible
status, a measured restore drill, and the runbook, guides, defect register, training record, and signed
handover record. No new business features are added; defects found are handled under change control.

## Technical Context

**Language/Version**: Python 3.12 (reconciliation CLI and acceptance helpers); PowerShell 7 (operator
and backup scripts); TypeScript/React unchanged

**Primary Dependencies**: Existing stack and tooling: pytest + httpx acceptance suite, `openpyxl` for
reading the real workbook and writing reports, Docker Compose, `pg_dump`/`pg_restore`, PowerShell
`ScheduledTasks` and `robocopy`. No new runtime dependency.

**Storage**: No schema change. Backup sets stay on a separate attached drive with the existing
30-day retention, plus a weekly removable off-site copy. Verification artefacts live under the backup
drive and the project docs.

**Testing**: Unit tests for the reconciliation comparator, retention pruning, and backup verification;
integration tests against a real workbook and a real database; the existing HTTP acceptance suite is
reused as the automated part of the evidence sheet; manual device checks are recorded with screenshots
and dates.

**Target Platform**: Windows 10/11 Pro reference server on the LAN; Windows desktop browser, Android
phone, iPhone.

**Project Type**: Web application (operations and verification work around the existing system)

**Performance Goals**: Complete acceptance within one working day; reconciliation of 8,000 rows under
5 minutes; backup verification under 2 minutes; restore drill within 2 hours; search and page targets
recorded per Phase 3.

**Constraints**: No new business features; fixes only for blocking defects under change control;
30 generated backup sets for retention (no 30-day wait); office owns conflict decisions; real customer
evidence stays in the office; backup destination separate from live data with a weekly off-site copy.

**Scale/Scope**: One reference server, three client devices, one real workbook of about 8,000 rows,
30 generated backup sets, one restore drill, five handover documents.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Operate and verify on the LAN without internet; persistent data | PASS — acceptance includes offline operation; backup/restore cover the persistent stores |
| II. House Number Identity & Normalization | Canonical identity, raw preservation, natural order verified | PASS — explicit acceptance and reconciliation checks |
| III. Multi-Attachment Integrity & 30 MB Limit | Exact boundary and scan PDF verified | PASS — exact byte boundary, upload and scan, in the evidence sheet |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export links, non-destructive import, issue reporting verified | PASS — reconciliation and document-link checks prove it on the real data |
| V. Explicit Role & Granular Permission Enforcement | Full matrix verified on the backend | PASS — matrix evidence per role; public link scoping checked |
| Scale Readiness (8,000+) | Search, paging, detail at target scale | PASS — measured against the real dataset |
| Predictable Error Handling | Clear failures verified | PASS — failure paths included in acceptance and restore drills |
| Backup Discipline | Automated DB + attachment backup documented and supported | PASS — central scope of this phase, including off-site copy and a proven restore |

**Gate result**: PASS. No violations and no exceptions.

**Post-design re-check (after Phase 1 artifacts)**: PASS, unchanged. The designs add only verification,
reconciliation, backup-operations, and handover artefacts; they do not alter customer, attachment,
authentication, or import behaviour. Every backup and recovery requirement maps to an operator script
and a recorded result.

## Project Structure

### Documentation (this feature)

```text
specs/005-verification-qa-backup/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── acceptance-evidence.md
│   ├── reconciliation-report.md
│   ├── backup-status.schema.json
│   ├── operator-scripts.md
│   └── handover-contents.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/
├── app/tools/
│   ├── reconcile_import.py     # independent source-vs-system reconciliation CLI
│   └── backup_status.py        # optional reader used by tests/tools
└── tests/
    ├── unit/
    │   ├── test_reconcile_comparator.py
    │   ├── test_backup_retention.py
    │   └── test_backup_verification.py
    └── integration/
        └── test_reconcile_real_workbook.py

scripts/
├── verify-backup.ps1           # manifest, dump integrity, file counts; writes status JSON
├── prune-backups.ps1           # retention logic extracted for testing and reuse
├── offsite-copy.ps1            # weekly removable-drive copy with a copy record
├── restore-drill.ps1           # timed restore plus count and sampled-file checks
├── run-acceptance.ps1          # automated suite + evidence sheet scaffold
└── record-defect.ps1           # append/update the defect register entry

docs/
├── RUNBOOK.md                  # extended with verification and backup operations
├── ADMIN-GUIDE.md
├── STAFF-GUIDE.md
├── KNOWN-ISSUES.md
├── HANDOVER-RECORD.md
├── ACCEPTANCE-EVIDENCE.md      # generated/curated from the harness
└── TRAINING-RECORD.md

data/backups/                   # backup sets (host)
<offsite removable drive>/      # weekly copies, recorded by offsite-copy.ps1
```

**Structure Decision**: Verification logic that needs the database or workbook lives in the backend as
small CLI tools so it reuses the product's own data rules; host-only operations (scheduled tasks, drive
rotation, restore) stay in `scripts/`. Evidence and handover documents are plain files so the office can
keep and sign them.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Retention proven with 30 generated sets plus a triggered scheduled run | Avoids a 30-day handover delay while still testing the prune logic and the registered task | Waiting 30 nights delays handover; skipping retention proof entirely leaves the prune path untested |
| Reconciliation reads the source workbook independently and compares it to the API/database | Proves the import from the office's own file, not from a re-export of the system | Comparing an export to the same system proves nothing; direct DB inserts would bypass import rules |
| Off-site copy is a recorded weekly rotation of the latest good set | Gives protection against fire/theft with a simple operator habit | Keeping only the attached drive loses everything with the server; a NAS adds infrastructure not known to exist |
| Backup verification writes a small status JSON read by `status.ps1` | Makes failures visible without reading raw logs | Parsing logs is error-prone and not operator-friendly |
| Defects are kept in a Markdown register with IDs | Fits the office's file-based documentation and the reply/decision style | A ticket system is out of scope for a single office |
