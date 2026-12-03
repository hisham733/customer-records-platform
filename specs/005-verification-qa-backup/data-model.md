# Data Model: Verification, QA, Backup & Handover

**Feature**: `005-verification-qa-backup` | **Date**: 2026-11-24

Phase 5 adds no database tables. Its entities are evidence and operational records stored as files next
to the system documentation and backup sets. The only machine-readable operational file is the backup
status JSON.

## Acceptance Evidence Sheet

Markdown table (one row per step) with these fields:

| Field | Type | Rules |
|---|---|---|
| `ID` | `A-001` style | Unique, stable across reruns |
| `Criterion` | text | References an FR/SC from this or an earlier phase |
| `Flow` | text | Sign-in, customers, attachments, scan, public link, export, import, permission, offline, backup, restore |
| `Device` | text | Reference server, Windows desktop, Android phone, iPhone |
| `Version` | text | OS/browser version recorded at the run |
| `Operator` | text | Person who ran it |
| `Date` | date | ISO date |
| `Result` | enum | `pass`, `fail`, `accepted workaround`, `not applicable` |
| `Evidence` | path | Screenshot, report, or log file |
| `Notes` | text | Workaround, defect ID, or observation |

Sign-off block: handover date, participants, software version, server address, both backup locations,
and signatures.

## Reconciliation Report (`.xlsx`)

Produced by `python -m app.tools.reconcile_import --source <workbook> --output <file>`.

### `Summary` sheet

| Field | Meaning |
|---|---|
| `Source rows` | Data rows read from the workbook |
| `System customers` | Customers returned by the API at run time |
| `Matched` | Source rows with a matching canonical house number |
| `Missing in system` | Source rows with no matching customer |
| `Extra in system` | Customers with no source row |
| `Field mismatches` | Matched rows with a differing name, notes, or additional field |
| `Duplicate source` | More than one source row for the same canonical house number |
| `Conflicts requiring decision` | Source conflicts without an office decision |
| `Unexplained differences` | Rows still unresolved (must be zero for sign-off) |
| `Run at`, `Source file`, `System address` | Run metadata |

### `Customers` sheet

One row per source row and one per extra system customer:

| Field | Meaning |
|---|---|
| `Source row` | Spreadsheet row, blank for system-only |
| `Raw house number` | As typed in the source |
| `Canonical house number` | Derived by the product rule |
| `Status` | `matched`, `missing_in_system`, `extra_in_system`, `field_mismatch`, `duplicate_source`, `conflict_decision_required` |
| `Difference` | Field-level detail (`name`, `notes`, `unit`, ...) |
| `System value` / `Source value` | The compared values |

### `Decisions` sheet

| Field | Rules |
|---|---|
| `Source row` or `Canonical` | Identifies the conflict |
| `Conflict` | Short description |
| `Office decision` | `merge`, `rename`, `keep`, or `remove` |
| `Applied` | `yes`/`no` |
| `Decided by`, `Decided on` | Office record |

## Backup Set (Phase 1 schema, reused)

Existing directory:

```text
<BACKUP_DIR>/<YYYY-MM-DD_HHMMSS>/
├── database.dump
├── attachments/
├── legacy-import/
├── manifest.json
└── README.txt
```

`manifest.json` keeps the Phase 1 fields (`schema_version`, `set_name`, `status`, times, counts,
sizes). Phase 5 adds a verification result in the status file, not in the manifest.

## `backup-status.json`

Written by `scripts/verify-backup.ps1` next to the backup sets.

| Field | Type | Rules |
|---|---|---|
| `schema_version` | integer | `1` |
| `checked_at` | timestamp | ISO 8601 |
| `set_name` | string | Newest successful set, or the failed candidate |
| `status` | enum | `ok`, `failed`, `missing` |
| `database_dump_ok` | boolean | `pg_restore --list` succeeded |
| `attachments_ok` | boolean | Count and size match the manifest |
| `legacy_import_ok` | boolean | Count and size match the manifest |
| `manifest_ok` | boolean | Status `success` and required fields present |
| `error` | string/null | Short operator-readable reason |
| `next_backup_at` | timestamp/null | From the registered schedule when known |

## Off-site Copy Record (`offsite-copy.json`)

| Field | Type | Rules |
|---|---|---|
| `schema_version` | integer | `1` |
| `copied_at` | timestamp | ISO 8601 |
| `set_name` | string | Source backup set |
| `destination` | string | Removable drive label/path |
| `files_copied` | integer | Matches the manifest |
| `bytes_copied` | integer | Matches the manifest |
| `dump_sha256` | string | Hash of `database.dump` |
| `manifest_sha256` | string | Hash of `manifest.json` |
| `status` | enum | `ok`, `failed` |
| `error` | string/null | Reason when failed |

## Restore Drill Record

Markdown or JSON record with: backup set, drill start and finish, duration, target (2 hours), customer
counts before/after, attachment counts before/after, sampled document hashes matched, result, operator,
and notes. A mismatch or over-target duration is `failed`.

## Defect Record

Markdown table:

| Field | Rules |
|---|---|
| `ID` | `D-001` style |
| `Severity` | `critical`, `high`, `medium`, `low` |
| `Flow` | Affected acceptance flow |
| `Impact` | User/business effect |
| `Owner` | Person responsible |
| `Workaround` | Text or `none` |
| `Status` | `open`, `resolved`, `accepted` |
| `Evidence` | Link to evidence/screenshot |

Sign-off requires zero open `critical` and `high` defects.

## Handover Record

Markdown with: handover date, participants, software version, server address, backup drive and off-site
location, evidence sheet reference, training attendees, open accepted defects, and signatures.

## Document Inventory

| Document | Audience | Required |
|---|---|---|
| `docs/RUNBOOK.md` | Operator/admin | yes |
| `docs/ADMIN-GUIDE.md` | Administrator | yes |
| `docs/STAFF-GUIDE.md` | Staff | yes |
| `docs/KNOWN-ISSUES.md` | All | yes |
| `docs/ACCEPTANCE-EVIDENCE.md` | Manager/operator | yes |
| `docs/TRAINING-RECORD.md` | Manager | yes |
| `docs/HANDOVER-RECORD.md` | Manager | yes |

## Relationships

```mermaid
erDiagram
    ACCEPTANCE_SHEET ||--o{ DEFECT : "records"
    ACCEPTANCE_SHEET ||--o{ EVIDENCE_FILE : "points to"
    RECONCILIATION_REPORT ||--o{ DECISION : "needs"
    BACKUP_SET ||--|| BACKUP_STATUS : "verified by"
    BACKUP_SET ||--o| OFFSITE_COPY : "copied to"
    BACKUP_SET ||--o| RESTORE_DRILL : "restored in"
    HANDOVER_RECORD ||--|| ACCEPTANCE_SHEET : "signs off"
    HANDOVER_RECORD ||--|| DOCUMENT_INVENTORY : "delivers"
```

## Mapping from spec entities

| Spec entity | Realization |
|---|---|
| Acceptance Evidence Sheet | `docs/ACCEPTANCE-EVIDENCE.md` plus the evidence folder |
| Reconciliation Report | Generated `.xlsx` with Summary/Customers/Decisions |
| Backup Set | Phase 1 backup directory and manifest |
| Restore Drill Record | Drill record written by `restore-drill.ps1` |
| Handover Package | The document inventory above |
| Defect Record | `docs/KNOWN-ISSUES.md` |
