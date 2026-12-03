# Quickstart & Acceptance Guide: Verification, QA, Backup & Handover

**Feature**: `005-verification-qa-backup` | **Date**: 2026-11-24

A run/validation guide for the final acceptance. Schemas and formats are in [`contracts/`](contracts/);
operational records are described in [`data-model.md`](data-model.md).

## Prerequisites

- Phases 1–4 deployed and their automated suites green.
- Reference Windows server, the office LAN, and the three acceptance devices.
- The real customer workbook and the legacy document folder supplied by the office.
- A separate backup drive with room for 30 sets, plus a removable drive kept off-site.
- `docs/ACCEPTANCE-EVIDENCE.md`, `docs/KNOWN-ISSUES.md`, and the handover documents initialized.

## 1. Start clean and run the automated acceptance

```powershell
.\scripts\start.ps1
.\scripts\run-acceptance.ps1
```

Expected: the stack is healthy; automated acceptance covers sign-in, permissions, customers,
attachments, public links, export, import, legacy ingestion, and offline operation. Paste the summary
into the evidence sheet with the app version and date.

## 2. Complete the manual device checks

Record one row per check with the exact device/browser version and a screenshot under
`docs/evidence/`:

| Check | Device | Expected |
|---|---|---|
| First-visit CA trust | Android, iPhone | No security warning after trust install |
| Multi-page scan | Android Chrome, iOS Safari | One PDF attached in reviewed order |
| 30 MB exact upload | Windows desktop | Accepted |
| 30 MB + 1 byte upload | Windows desktop | Refused with a size message |
| Scan PDF over 30 MB | Phone | Refused with guidance, nothing attached |
| Spreadsheet link | Windows desktop Excel | Document opens without sign-in |
| Permission matrix | One session per role | Allowed succeeds, denied names the permission |
| Offline session | Windows desktop | Status, search, and document open still work |

## 3. Reconcile the real workbook

```powershell
docker compose run --rm --no-deps --entrypoint python backend -m app.tools.reconcile_import `
  --source /data/legacy-import/reconciliation/source.xlsx `
  --output /data/imports/reconciliation/report.xlsx `
  --base-url http://backend:8000 `
  --username <admin> --password <password>
```

The source workbook must be placed in the read-only legacy folder; the report is written to the import
staging folder, both already mounted on the backend service.

Expected:

- The report opens with `Summary`, `Customers`, and `Decisions`.
- `Unexplained differences` reaches `0` before sign-off.
- Every `duplicate_source` or `conflict_decision_required` row has an office decision, applied and
  recorded.

Workflow for conflicts: office fills the `Decisions` sheet → builder applies via the UI/import →
rerun reconciliation → repeat until zero unexplained.

## 4. Final migration and data freeze

1. Announce the freeze with start and end times.
2. Run the final import and reconciliation.
3. Capture any edits made after the freeze as a short delta and re-apply or record them.
4. Record freeze times and the final counts in the handover notes.

Expected: customer count and all fields match; every valid legacy file is copied and linked; every
invalid file is in the issue report.

## 5. Prove backups, retention, and visibility

```powershell
# Trigger the registered nightly task once
schtasks /Run /TN "RecordsStack-Backup"
.\scripts\verify-backup.ps1
.\scripts\prune-backups.ps1 -DryRun
```

Expected: a new successful set; `backup-status.json` reports `ok`; `status.ps1` shows the backup status.

Retention proof (30 generated sets):

```powershell
.\scripts\prune-backups.ps1 -Root D:\BackupTest -RetentionDays 30
```

Create 35 synthetic successful sets and one failed set first (the task's test helper does this); expected:
30 successful sets kept, failed set untouched, 5 older sets removed.

Failure drill: point the backup destination at a full or missing path and run the backup.
Expected: failure visible in `backup-status.json` and `status.ps1`; last good set untouched.

## 6. Weekly off-site copy

```powershell
.\scripts\offsite-copy.ps1 -Destination E:\RecordsBackup
```

Expected: a verified copy with `offsite-copy.json` recording set, date, counts, and hashes. Move the
drive off-site and record the date and location in the evidence sheet.

## 7. Restore drill

```powershell
.\scripts\restore-drill.ps1 -Set <timestamp> -Force
```

Expected: all parts healthy within 2 hours; customer and attachment counts match; sampled documents
match the backup; the drill record is written.

## 8. Defects, evidence, training, and sign-off

1. Record any failure with `scripts/record-defect.ps1`; attach screenshots to the evidence row.
2. Confirm zero open critical/high defects; medium/low accepted with workarounds.
3. Deliver training to one administrator and two staff; record attendees.
4. Complete `docs/ACCEPTANCE-EVIDENCE.md`, `docs/KNOWN-ISSUES.md`, and
   `docs/HANDOVER-RECORD.md`.
5. Have the office manager sign.

## 9. Test commands

```powershell
.\scripts\run-acceptance.ps1
cd frontend; npm run test; npm run lint; npm run build
docker compose run --rm --no-deps -e TEST_DATABASE_URL=... backend python -m pytest -q
```

## 10. Evidence checklist against the spec

| Criterion | Where recorded |
|---|---|
| SC-001/SC-002 acceptance and no blocking defects | Evidence sheet, defect register |
| SC-003 30 MB boundary | Evidence rows (upload and scan) |
| SC-004 normalization/duplicates | Evidence rows |
| SC-005 scan Android/iPhone | Evidence rows |
| SC-006 spreadsheet links | Evidence row |
| SC-007/SC-008 reconciliation and documents | Reconciliation report + issue report |
| SC-009 retention and scheduled task | Retention proof + task inspection |
| SC-010 failure visibility | Failure drill |
| SC-011 restore drill | Drill record |
| SC-012 performance at 8,000 | Evidence rows |
| SC-013 permission matrix | Evidence rows |
| SC-014 runbook walkthrough | Training record |
| SC-015/SC-016 sign-off and off-site | Handover record + off-site record |
| SC-017 office decisions | Decisions sheet |
