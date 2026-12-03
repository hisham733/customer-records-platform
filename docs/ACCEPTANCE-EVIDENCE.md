# Acceptance Evidence: Customer Records Platform

> **SUPERSEDED FOR UI (feature 007, 2026-11-25):** Every row below was collected against the old
> English interface. It is obsolete for the Arabic-only UI. Re-run the device rows against the Arabic
> build and record the new evidence; keep the old rows only as history.
>
> **Feature 008 automated evidence (2026-11-26):** backend 259, frontend 67, Playwright 20 passed;
> settings/audit/file-policy tests and the live migration are recorded above. Physical-device rows
> still require the final acceptance run.
>
> **Feature 009 automated evidence (2026-11-26):** backend 277, frontend 70, Playwright 24, PowerShell
> script 5 passed; migration 0009 applied live, a real backup set verified (`2026-11-26_133254`), the
> heartbeat was `idle`, and the read-only mount was verified. Windows Task Scheduler registration remains
> for the reference server.
>
> **Feature 010 automated evidence (2026-11-26):** backend 288, frontend 72, Playwright 28 passed;
> migration 0010 applied; a live attachment merge produced a 3-page `source_type=merge` PDF. Customer
> merge and merge UI journeys were verified in tests. Physical-device acceptance remains.
>
> **Feature 011 automated evidence (2026-11-26):** backend 296, frontend 75, Playwright 32 passed;
> 8k summary/first-page checks under 2 seconds; duplicate/missing-block read-only and hand-off tests pass.
> No 011 schema change was added; live data-quality summary returned 1 customer, 0 duplicate groups and
> 1 missing-block customer. During local acceptance a real audit bug was fixed: deleting a user with
> audit history now clears `audit_events.actor_user_id` via migration 0011 without mutating other audit
> fields. The Windows/iPhone device matrix remains. The local acceptance credential must be rotated
> before handover.

**Version**: `.env` `APP_VERSION` at the acceptance run
**Reference server**: `<server host / fixed address>`
**Run date**: `<YYYY-MM-DD>`
**Operator**: `<name>`
**Manager**: `<name>`

Record one result per row. `Evidence` is a path under `docs/evidence/`. A pass without an evidence
pointer is invalid. A fail must reference a defect ID in `docs/KNOWN-ISSUES.md`.

## Automated results

<!-- AUTOMATED-RESULTS:START -->
| Date | Suite | Result |
|---|---|---|
| 2026-11-25 | Backend `pytest -q` | 232 passed |
| 2026-11-25 | Backend `ruff check .` | clean |
| 2026-11-25 | Frontend `npm run lint` | clean |
| 2026-11-25 | Frontend `npm run test` | 61 passed |
| 2026-11-25 | Frontend `npm run build` | built |
| 2026-11-25 | Playwright `npm run test:e2e` | 14 passed, 2 mobile-only skips |
| 2026-11-26 | Backend `pytest -q` | 259 passed |
| 2026-11-26 | Backend `ruff check .` | clean |
| 2026-11-26 | Frontend `npm run lint` | clean |
| 2026-11-26 | Frontend `npm run test` | 67 passed |
| 2026-11-26 | Frontend `npm run build` | built |
| 2026-11-26 | Playwright `npm run test:e2e` | 20 passed, 2 mobile-only skips |
| 2026-11-26 | Backend `pytest -q` (009) | 277 passed |
| 2026-11-26 | Backend `ruff check .` (009) | clean |
| 2026-11-26 | Frontend `npm run lint` (009) | clean |
| 2026-11-26 | Frontend `npm run test` (009) | 70 passed |
| 2026-11-26 | Playwright `npm run test:e2e` (009) | 24 passed, 2 mobile-only skips |
| 2026-11-26 | PowerShell script tests (009) | 5 passed |
| 2026-11-26 | Backend `pytest -q` (010) | 288 passed |
| 2026-11-26 | Backend `ruff check .` (010) | clean |
| 2026-11-26 | Frontend `npm run test` (010) | 72 passed |
| 2026-11-26 | Frontend `npm run build` (010) | built |
| 2026-11-26 | Playwright `npm run test:e2e` (010) | 28 passed, 2 mobile-only skips |
| 2026-11-26 | Backend `pytest -q` (011 + audit fix) | 297 passed |
| 2026-11-26 | Backend `ruff check .` (011) | clean |
| 2026-11-26 | Frontend `npm run test` (011) | 75 passed |
| 2026-11-26 | Frontend `npm run build` (011) | built |
| 2026-11-26 | Playwright `npm run test:e2e` (011) | 32 passed, 2 mobile-only skips |
| 2026-11-26 | Acceptance `pytest tests/acceptance` (local Linux rehearsal) | 22 passed, 3 Windows-only skipped |
<!-- AUTOMATED-RESULTS:END -->

## Device matrix

| Device | OS | Browser | Version |
|---|---|---|---|
| Reference server | Windows 10/11 Pro | - | - |
| Windows desktop | Windows 10/11 | Chrome or Edge | |
| Android phone | Android 10+ | Chrome | |
| iPhone | iOS 15+ | Safari | |

## Evidence rows

| ID | Criterion | Flow | Device | Version | Operator | Date | Result | Evidence | Notes |
|---|---|---|---|---|---|---|---|---|---|
| A-001 | FR-001/SC-002 startup and health | startup | Reference server | | | | | | |
| A-002 | FR-009 status shows all parts | status | Reference server | | | | | | |
| A-003 | FR-003/SC-003 HTTPS and device trust | trust | Android / iPhone | | | | | | |
| A-004 | FR-012 offline operation | offline | Windows desktop | | | | | | |
| A-005 | FR-001 sign-in and sign-out | sign-in | Windows desktop | | | | | | |
| A-006 | FR-013 forced password change | sign-in | Windows desktop | | | | | | |
| A-007 | FR-004 lockout after five failures | sign-in | Windows desktop | | | | | | |
| A-008 | FR-006/FR-007 nine permissions | permission | Windows desktop | | | | | | |
| A-009 | FR-010 backend refusal names permission | permission | Windows desktop | | | | | | |
| A-010 | FR-014 last administrator protected | permission | Windows desktop | | | | | | |
| A-011 | FR-001/FR-019 natural order and paging | customers | Windows desktop | | | | | | |
| A-012 | FR-002 search by house, name, note | customers | Windows desktop | | | | | | |
| A-013 | FR-003 search at 8,000 (SC-012) | performance | Local Linux (rehearsal) | Ubuntu 26.04 / Python 3.14.4 | opencode | 2026-11-25 | pass | docs/evidence/performance.txt | 8,000 synthetic customers; p95 first page 15.6 ms, searches 54–66 ms; re-confirm on the reference server at handover |
| A-014 | FR-005 create customer | customers | Windows desktop | | | | | | |
| A-015 | FR-006/SC-004 duplicate rejection | customers | Windows desktop | | | | | | |
| A-016 | FR-006/SC-004 `43 -- 6`→`43-6`, `44--6`→`44-6` | customers | Windows desktop | | | | | | |
| A-017 | FR-007 edit customer | customers | Windows desktop | | | | | | |
| A-018 | FR-008 dual delete permissions | customers | Windows desktop | | | | | | |
| A-019 | FR-010/FR-012 multi-file upload | attachments | Windows desktop | | | | | | |
| A-020 | SC-003 31,457,280 bytes accepted | attachments | Windows desktop | | | | | | |
| A-021 | SC-003 31,457,281 bytes refused | attachments | Windows desktop | | | | | | |
| A-022 | FR-016 metadata hidden without `attachments.view` | attachments | Windows desktop | | | | | | |
| A-023 | FR-017/FR-026 download inline and download | attachments | Windows desktop | | | | | | |
| A-024 | FR-018 delete attachment and link | attachments | Windows desktop | | | | | | |
| A-025 | FR-025/SC-007 public link without sign-in | public link | Windows desktop | | | | | | |
| A-026 | FR-027/SC-008 deleted link not found | public link | Windows desktop | | | | | | |
| A-027 | FR-020/SC-005 three-page scan Android | scan | Android phone | | | | | | |
| A-028 | FR-020/SC-005 three-page scan iPhone | scan | iPhone | | | | | | |
| A-029 | SC-012 oversized scan refused | scan | Phone | | | | | | |
| A-030 | FR-001/SC-001 export workbook | export | Windows desktop | | | | | | |
| A-031 | FR-003/SC-006 spreadsheet link opens | export | Windows desktop | | | | | | |
| A-032 | FR-009 import customer rows | import | Windows desktop | | | | | | |
| A-033 | FR-013/FR-016 legacy files copied and reported | import | Windows desktop | | | | | | |
| A-034 | FR-014/FR-015 real dataset reconciliation zero differences | reconciliation | Windows desktop | | | | | | |
| A-035 | FR-024 import issue report matches screen | import | Windows desktop | | | | | | |
| A-036 | FR-019 nightly task registered and triggered (SC-009) | backup | Reference server | | | | | | |
| A-037 | FR-021/SC-009 30 generated sets retention | backup | Reference server | | | | | | |
| A-038 | FR-022/SC-010 backup failure visible | backup | Reference server | | | | | | |
| A-039 | FR-023/SC-016 off-site copy recorded | backup | Reference server | | | | | | |
| A-040 | FR-025/FR-026/SC-011 restore drill within 2h and RPO | restore | Reference server | | | | | | |
| A-041 | FR-030/FR-031/SC-015 handover signed | handover | Reference server | | | | | | |
| A-042 | SC-014 operator runbook walkthrough | handover | Reference server | | | | | | |

## Sign-off

| Field | Value |
|---|---|
| Handover date | |
| Participants | |
| Software version | |
| Server address | |
| Backup drive | |
| Off-site location | |
| Evidence reference | `docs/ACCEPTANCE-EVIDENCE.md` |
| Accepted defects | |
| Office manager signature | |
| Builder signature | |

