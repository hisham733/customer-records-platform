# Contract: Acceptance Evidence Sheet

**File**: `docs/ACCEPTANCE-EVIDENCE.md` | **Evidence folder**: `docs/evidence/`

## Columns

| Column | Required | Values |
|---|---|---|
| ID | yes | `A-001` style, unique |
| Criterion | yes | FR/SC reference and a short description |
| Flow | yes | sign-in, customers, attachments, scan, public link, export, import, permission, offline, backup, restore |
| Device | yes | reference server, Windows desktop, Android phone, iPhone |
| Version | yes | OS and browser version |
| Operator | yes | Name |
| Date | yes | `YYYY-MM-DD` |
| Result | yes | `pass`, `fail`, `accepted workaround`, `not applicable` |
| Evidence | yes for pass/fail | relative path under `docs/evidence/` |
| Notes | no | workaround, defect ID, observation |

## Rules

- Automated acceptance results are inserted from the pytest run with the date and build version.
- Manual rows (phone scan, spreadsheet links, device trust, offline, restore drill observation) are
  filled by the operator with a screenshot.
- A `fail` row references a defect ID in `docs/KNOWN-ISSUES.md`.
- `accepted workaround` requires a note and the manager's initials in the sign-off block.
- `not applicable` requires a reason.
- The sign-off block records handover date, participants, software version, server address, both backup
  locations, and signatures.
- The sheet is regenerated only by appending/updating rows; IDs are never reused.

## Minimum coverage

The sheet must contain at least one row for every critical flow and every SC in Phases 1–5, including:

- startup and health, LAN HTTPS and device trust, offline operation
- sign-in, lockout, forced change, every permission profile
- customer search/order/paging, create/edit/delete, duplicate rejection
- multi-attachment upload, 30 MB exact boundary, download, public link scope and revocation
- multi-page scan to one PDF on Android and iPhone
- Excel export, link opening from a spreadsheet, import, legacy ingestion, import report
- backup verification, off-site copy, retention proof, restore drill
- performance at 8,000 customers
