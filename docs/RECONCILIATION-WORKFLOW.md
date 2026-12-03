# Reconciliation Workflow

This workflow proves the real customer data after import and records the office's decisions for
conflicts. It follows `specs/005-verification-qa-backup/contracts/reconciliation-report.md`.

## 1. Import the real workbook

1. Announce the data-freeze window.
2. Import the office workbook through **Excel Sync**.
3. Wait for the job to complete; save its issue report as `docs/evidence/import-issues.xlsx`.
4. Record created/updated/files/issues counts in `docs/ACCEPTANCE-EVIDENCE.md`.

## 2. Run the reconciliation

```powershell
docker compose run --rm --no-deps --entrypoint python backend -m app.tools.reconcile_import `
  --source /data/legacy-import/reconciliation/source.xlsx `
  --output /data/imports/reconciliation/report.xlsx `
  --base-url http://backend:8000 `
  --username <admin> --password <password>
```

Save the report as `docs/evidence/reconciliation-YYYY-MM-DD.xlsx`.

## 3. Review differences

| Status | Action |
|---|---|
| `matched` | Nothing |
| `missing_in_system` | Fix by import/UI, then rerun |
| `extra_in_system` | Office decides: keep, remove, or rename |
| `field_mismatch` | Correct the source or the record, then rerun |
| `duplicate_source` / `conflict_decision_required` | Office records a decision |

## 4. Office decisions

In the `Decisions` sheet, for each conflict record one of:

- `merge` — keep one customer, attach both document sets, remove the duplicate.
- `rename` — give one record a corrected house number.
- `keep` — keep both records as intentionally separate (for example different blocks).
- `remove` — remove a record the office confirms is obsolete.

Record `Decided by` and `Decided on`. The builder applies the decision through the normal UI/import, then
sets `Applied = yes`.

## 5. Rerun to zero

Rerun reconciliation until `Summary.Unexplained differences = 0`. Record the final report in the handover
evidence. Final migration and any delta edits are recorded in `docs/HANDOVER-RECORD.md`.

## 6. Rules

- The builder never decides a resident's fate; only applies office decisions.
- Existing documents are never deleted by an import. A `remove` decision is an explicit UI action.
- A source row with no canonical value is a conflict, not a silent skip.
