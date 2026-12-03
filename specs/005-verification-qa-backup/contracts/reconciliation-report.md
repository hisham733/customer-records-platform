# Contract: Reconciliation Report

**Tool**: `python -m app.tools.reconcile_import` (backend container)
**Input**: the office workbook (read-only) and the running system's API
**Output**: an `.xlsx` report with `Summary`, `Customers`, and `Decisions` sheets

## Invocation

```text
python -m app.tools.reconcile_import \
  --source /data/legacy-import/reconciliation/source.xlsx \
  --output /data/imports/reconciliation/reconciliation-YYYY-MM-DD.xlsx \
  --base-url https://<SITE_ADDRESS> \
  --username <admin> --password <password>
```

- `--source` must be readable inside the container; the file is never modified.
- The tool calls the product API (admin session) and reads customers page by page plus attachments.
- It never writes to the database.
- Exit `0` when the report is written; `2` for a missing source/columns; `1` for an unreachable system.

## Summary sheet

| Field | Meaning |
|---|---|
| Source rows | Non-empty data rows in the workbook |
| System customers | Customers returned at run time |
| Matched | Source rows matched by canonical house number |
| Missing in system | Source rows with no customer |
| Extra in system | Customers not present in the source |
| Field mismatches | Matched rows with a name/notes/additional-field difference |
| Duplicate source | Canonical house numbers appearing more than once in the source |
| Conflicts requiring decision | Duplicate/conflict rows with no office decision |
| Unexplained differences | Unresolved differences; must be `0` for sign-off |
| Run at / source file / system | Run metadata |

## Customers sheet

One row per source row and one per system-only customer, with source row, raw and canonical house
number, status, difference field, source value, and system value. Status values:

`matched`, `missing_in_system`, `extra_in_system`, `field_mismatch`, `duplicate_source`,
`conflict_decision_required`.

## Decisions sheet

The office fills: identifier (source row or canonical), conflict description, `merge`/`rename`/`keep`/
`remove`, applied `yes`/`no`, decided by, decided on. The builder applies decisions through the normal
UI/import, then reruns reconciliation until `Unexplained differences = 0`.

## Rules

- Comparison uses canonical house number as the key; entered values, names, notes, and additional fields
  are compared as text.
- A source row with no canonical value is a conflict requiring a decision, not a silent skip.
- The report includes attachment counts per matched customer; a missing document is a difference.
- The tool does not decide business outcomes; it only reports and tracks the office's decisions.
