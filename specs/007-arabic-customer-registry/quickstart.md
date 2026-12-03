# Quickstart & Validation: Arabic Customer Registry

**Feature**: `007-arabic-customer-registry` | **Date**: 2026-11-25

A run-and-verify guide. The field, search, Excel and UI contracts live in `contracts/` and
`data-model.md`; this file proves the feature end to end.

## Prerequisites

- The stack runs on the office LAN over HTTPS with the root CA trusted on the test devices.
- An administrator and a standard user; a phone and a desktop browser.
- Backend Python 3.12 environment, frontend Node 20+, Playwright browsers installed.
- An Arabic test workbook and the existing English-headed workbook for the import checks.

## Build and test

```bash
# backend
cd backend
python -m pytest -q
ruff check .

# frontend
cd ../frontend
npm run lint
npm run test
npm run build
npx playwright install --with-deps
npm run test:e2e

# rebuild the running stack
cd ..
docker compose up -d --build backend frontend
```

Apply the migration and backfill existing search text:

```bash
docker compose exec -T backend alembic upgrade head
docker compose exec -T backend python -m app.tools.backfill_search_text
```

For the local demo stack, the project is `records-live` and the site is `https://records.office.lan/`.

## 1. Arabic-only interface and RTL

1. Sign in on a phone and a desktop. Every label, message, validation, empty/loading/error, dialog,
   scanner, Excel, Users, Status and Branding screen is Arabic.
2. Confirm right-to-left layout on every page; no English interface text remains.
3. Confirm dates use Arabic month names, while house numbers and counts keep Latin digits.
4. Confirm the primary bar is `العملاء · إضافة · مسح · إكسل · المزيد`; Status is under `المزيد`; the
   app opens on the customer list at `/customers`.
5. At 320–430 px and on desktop, confirm no horizontal clipping, 44×44 px actions, safe areas,
   keyboard focus and reduced-motion behavior.

## 2. Four fields, block and identity

1. Create a customer with name, block, housing and note. Block is optional; name and housing are
   required.
2. Enter `43 -- 6` as housing; confirm it displays as `43-6` and the raw value is preserved where the
   interface shows it.
3. Create the same housing in a different block; confirm it is rejected as a duplicate.
4. Edit a customer and clear the block; confirm it remains valid.
5. Confirm every record has a block; records without a block are rejected.

## 3. Live search

1. Type part of a name on the customer list; results update without pressing Search.
2. Type a block, housing or note; matching customers appear.
3. Type `احمد` for `أحمد`, omit diacritics, or type `مصطفي` for `مصطفى`; the same records match.
4. Type quickly and confirm an older response never replaces the newest query; confirm the Arabic
   empty state when nothing matches.
5. With 8,000 customers, confirm 95% of first-page searches return in under one second and the
   results update within one second of pausing.

## 4. Arabic Excel and reconciliation

1. Export the customer workbook; confirm the `العملاء` and `المستندات` sheets, Arabic headers,
   block, housing, raw value, name, note and document count.
2. Re-import the Arabic export; confirm it is accepted and no data is lost.
3. Import an existing English-headed workbook; confirm the aliases still work and block is populated
   where present.
4. Import invalid, missing and duplicate rows; confirm valid rows continue and the issue report is
   Arabic with the stable issue codes.
5. Run reconciliation against the source workbook; confirm the summary, customers and decisions are
   Arabic, include block, and reach the office-agreed result without changing the house-number
   identity.
6. Re-run the 8,000-row import/reconciliation and confirm the unexplained-difference target remains
   met.

## 5. Installable app

1. On the iPhone and Android phone, install from the LAN address; confirm the Arabic app name,
   description and right-to-left layout.
2. Launch standalone; confirm the current logo/icon and the Arabic sign-in/change-password flow.
3. Stop the server and open the installed app; confirm the Arabic unreachable state and no cached
   customer records.
4. If the app name or logo changes later, remove and re-add the installed app as instructed.

## 6. Regression

Run the updated automated suites and spot-check:

- sign-in, lockout, forced password change and the permission matrix;
- customer create/edit/delete, duplicate rejection and normalization;
- multi-attachment upload, 30 MB boundary, public link, phone scan to one PDF;
- Excel export/import, legacy ingestion, issue report, reconciliation;
- status, backup status and offline LAN operation.

Expected: zero critical/high regressions; the Arabic UI and live search are the only intended
changes.

## Troubleshooting

| Symptom | Check |
|---|---|
| English text on a page | Locate the string in `frontend/src/lib/strings.ts`; confirm the page uses the catalog |
| RTL layout mirrors incorrectly | Replace physical left/right classes with `start/end`, `ps/pe`, `ms/me` |
| Arabic variant search misses | Confirm `search_text` was backfilled and the query uses `normalize_arabic` |
| Existing records unsearchable after deploy | Run `python -m app.tools.backfill_search_text` |
| Excel import rejects Arabic headers | Confirm the header aliases in `backend/app/excel/headers.py` |
| Excel sheet is left-to-right | Confirm the sheet view is set right-to-left in the workbook builder |
| Installed app still shows English | Remove and re-add the app; confirm the Arabic manifest is served |
| Live search shows stale results | Confirm abort/cancellation and that only the latest query is applied |
| House number appears converted | Keep Latin digits for numbers and house numbers; only dates/localized wording use Arabic |
| Duplicate accepted across blocks | Confirm the unique check uses `(block, canonical_house_number)`; different blocks are allowed |

## Validation results (2026-11-25)

| SC | Result | Evidence |
|---|---|---|
| SC-001 Arabic/RTL everywhere | Automated pass; device read-through pending | `frontend/tests/rtl.test.ts`, Arabic page tests, Playwright RTL checks |
| SC-002 four fields + unique housing | Pass | `NewCustomerPage.test.tsx`, `test_customer_identity.py`, Arabic search tests |
| SC-003 8k search/live update | Pass on threshold (<1s p95); live update in Playwright | `test_customer_search_scale.py`, `CustomersPage.live-search.test.tsx`, e2e live search |
| SC-004 Arabic variants/diacritics | Pass | `test_customer_search_arabic.py`, `test_arabic_normalization.py` |
| SC-005 Arabic Excel/reconciliation | Pass | export/import/report/reconcile tests, Arabic round-trip import |
| SC-006 install on iOS/Android | Pending device run | T038 |
| SC-007 critical-flow regressions | Automated pass; device/phase-5 pending | full backend suite, frontend suite, e2e |
| SC-008 WCAG/44px/focus | Partial: focus, reduced motion and target sizes in code; contrast audit not recorded | manual audit pending |
| SC-009 320–430/desktop | Pass at 320 and desktop; landscape not recorded | Playwright 320 px clip check |
| SC-010 existing data/attachments/links | Pass in automated suites | export/import/attachment tests |
| SC-011 start on Customers; Status under More | Pass | e2e navigation and Status-from-More tests |
| SC-012 browser acceptance coverage | Pass for primary phone/desktop journeys | `frontend/e2e/arabic-shell.spec.ts` |

**Automated run**: backend `pytest` and `ruff` clean; frontend lint/test/build clean; Playwright
14 passed with 2 mobile-only skips. **Deviations**: device installation, landscape, contrast and the
phase-5 device matrix remain manual; the phase-5 evidence must be re-taken on this Arabic build.

## After this feature

Features 008 (app name, file limits, backup schedule, audit) and 009 (merge) follow. The phase‑5
acceptance and handover must be re-run on the final Arabic/settings system; the current English
acceptance evidence is obsolete for this UI.
