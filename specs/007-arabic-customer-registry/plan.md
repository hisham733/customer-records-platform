# Implementation Plan: Arabic Customer Registry

**Branch**: `007-arabic-customer-registry` | **Date**: 2026-11-25 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/007-arabic-customer-registry/spec.md`

## Summary

Make the customer-records application Arabic-only and right-to-left on phone and desktop, add the
four-field customer shape (name, block, housing/house number, note), make search update live while
typing across all four fields with Arabic letter-variant handling, move Status under More and add an
Add tab, and make Excel export/import, issue reports, reconciliation, validation messages and the
installable app Arabic. The house number remains the unique identity with its existing normalization;
block is required and part of the unique identity. Existing permissions, attachments, scanning, 30 MB
limit, public links, offline behavior, backup status and security are preserved.

Settings, audit log, backup scheduling, duplicate merge, attachment merge and an editable app name
are features 008/009 and are out of scope here.

## Technical Context

**Language/Version**: Python 3.12 (backend); TypeScript 5.5 with React 18.3 (frontend); PowerShell 7
(operator scripts, unchanged)

**Primary Dependencies**: Existing FastAPI, SQLAlchemy 2, Alembic, PostgreSQL 16, openpyxl, React 18,
React Router 6, Vite 5, Tailwind CSS 3, Radix Dialog, pdf-lib. New dev-only dependency:
`@playwright/test` for browser acceptance. No new backend runtime dependency; Arabic normalization is
implemented in-house. Arabic fonts are self-hosted static assets.

**Storage**: Existing PostgreSQL. Add `customers.block` (nullable) and an internal normalized
`customers.search_text`; no new store. Existing attachment/import staging and branding storage are
unchanged.

**Testing**: pytest unit/contract/integration; Vitest + Testing Library; Playwright browser
acceptance; the existing HTTP acceptance suite updated for Arabic/block/headers; existing script
tests unaffected.

**Target Platform**: Windows 10/11 Pro reference server via Docker Compose; LAN clients on iOS
Safari, Android Chrome, Windows Chrome/Edge.

**Project Type**: Web application (existing `backend/`, `frontend/`).

**Performance Goals**: At 8,000 customers, 95% of first-page live searches return in under one
second; the result updates within one second of the user pausing typing; no regression to the
existing 8,000-record list/detail targets.

**Constraints**: Arabic-only UI with no English interface text; right-to-left on every page; house
number is unique within a block and keeps `43 -- 6` → `43-6` normalization; block is required and
non-identifying; 30 MB file limit, permissions, attachments, scanning, public links, offline behavior
and backup status unchanged; installer/runbook documentation may remain English; no settings, audit,
backup scheduling, merge or editable app name in this feature.

**Scale/Scope**: One office; ~8,000 customers; four primary customer fields; all existing pages and
states Arabic; one new Add-customer route and one Status route; Arabic Excel/reconciliation/PWA.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle / Standard | Gate | Status |
|---|---|---|
| I. Local-First LAN & Docker Operation | Operate on the LAN without internet; local HTTPS; camera | PASS — Arabic fonts are local; no external service; existing Caddy/PWA/offline behavior unchanged |
| II. House Number Identity & Normalization | Canonical house number unique; normalization rules; raw preserved | PASS — house number remains unique; block is not identity; normalization unchanged; **no amendment needed** |
| III. Multi-Attachment Integrity & 30 MB Limit | Multiple attachments; exact 30 MB; scan to one PDF | PASS — limits and attachment/scan behavior unchanged |
| IV. Non-Destructive Excel Sync & Resilient File Ingestion | Export links; no silent deletion; issue reporting | PASS — Arabic export/import keeps the non-destructive rules; issue report remains |
| V. Explicit Role & Granular Permission Enforcement | Backend-enforced permissions; scoped links | PASS — permissions unchanged; Arabic refusal messages; no new access path |
| Quality, Performance & Reliability | 8,000+ responsive; predictable errors | PASS — normalized search at 8k; Arabic errors; predictable states |
| Backup Discipline | Documented automated backup before handover | PASS — backup scripts/status unchanged; phase-5 re-run after the feature |

**Gate result**: PASS. No violations, no exceptions, no constitution change.

**Post-design re-check (after Phase 1)**: PASS. The design adds one nullable column, one internal
search column, Arabic presentation/localization, and browser tests; it does not change identity,
attachment limits, permissions, storage architecture or backup behavior.

## Project Structure

### Documentation (this feature)

```text
specs/007-arabic-customer-registry/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── customer-api.md
│   ├── arabic-search.md
│   ├── excel-arabic.md
│   └── ui-rtl.md
└── tasks.md              # Phase 2 output (/speckit.tasks, not created here)
```

### Source Code (repository root)

```text
backend/
├── alembic/versions/0007_customer_block_search.py   # block + search_text + backfill
├── app/
│   ├── models/customer.py                           # block, search_text
│   ├── schemas/customers.py                         # block in public/create/update
│   ├── services/
│   │   ├── arabic.py                                # search normalization
│   │   ├── customers.py                             # create/update/search incl. block
│   │   ├── excel_import.py                          # block, Arabic issues, search_text
│   │   ├── excel_export.py                          # Arabic workbook
│   │   └── branding.py                              # Arabic manifest name/description/dir
│   ├── excel/
│   │   ├── headers.py                               # Arabic + English block/housing aliases
│   │   ├── export_workbook.py                       # Arabic headers/sheet names
│   │   ├── report_workbook.py                       # Arabic issue report
│   │   └── import_workbook.py                       # active/Customers sheet, Arabic headers
│   ├── schemas/errors.py / messages_ar.py            # Arabic user-facing errors
│   ├── api/customers.py                             # block in payload/response, q search
│   └── tools/
│       ├── backfill_search_text.py                  # idempotent search_text backfill
│       └── reconcile_*                              # Arabic report, block field
└── tests/                                           # unit/contract/integration updates

frontend/
├── index.html                                       # lang=ar, dir=rtl, Arabic title/meta
├── src/index.css                                    # Arabic fonts, RTL base, logical styles
├── tailwind.config.ts                               # Arabic font families, logical utilities
├── public/fonts/                                    # self-hosted Amiri + IBM Plex Sans Arabic
├── src/lib/
│   ├── strings.ts                                   # Arabic UI catalog
│   ├── format.ts                                    # Arabic dates/numbers (Latin digits for numbers)
│   ├── useDebouncedValue.ts                         # live-search delay
│   └── customers.ts                                 # block, abortable list
├── src/components/ and src/pages/                   # all Arabic/RTL; Add/Status nav; live search
├── e2e/                                             # Playwright Arabic/RTL/browser tests
├── playwright.config.ts
└── package.json                                     # @playwright/test dev dependency

docs/                                                # Arabic Admin/Staff guides; English install/runbook
tests/acceptance/                                    # Arabic/block/headers updates
```

**Structure Decision**: Keep the existing FastAPI + React split. Arabic presentation lives in the
frontend catalog/fonts/RTL styles; Arabic search normalization, Arabic document/Excel semantics and
Arabic server messages live in the backend so every client gets the same behavior. Playwright is a
frontend dev dependency and tests the real stack in a browser.

## Complexity Tracking

No constitution violations. Design choices worth recording:

| Choice | Why | Simpler alternative rejected because |
|---|---|---|
| Arabic-only string catalog, no i18n library | One language, no runtime language switching, smallest bundle and no new dependency | A full i18n library adds keys/loader overhead now for a switch that is not in scope |
| Custom Arabic normalization + one `search_text` column | Handles alef/yaa/taa-marbuta/diacritics/ tatweel at 8k without a database extension | `unaccent` does not handle Arabic variants; per-column OR queries are harder to keep consistent |
| Arabic domain messages + frontend code-to-Arabic mapping | The UI never shows English; machine codes stay stable; avoids translating every Pydantic message | Translating the whole validation layer is larger and couples the UI to framework messages |
| Dedicated `/customers/new` page + Add tab | Makes Add a first-class destination and removes the inline form from the list | Keeping only the FAB/inline form leaves the Add tab without a clear destination |
| Self-hosted Arabic fonts | No internet at runtime; consistent Arabic typography | System-only fonts vary by device and can make Arabic headings inconsistent |
| Playwright browser acceptance | Proves Arabic/RTL, live search, navigation and PWA in a real browser | jsdom cannot verify RTL layout or install behavior |

## Phase 0 and Phase 1 outputs

- `research.md` records the Arabic-only/RTL, normalization, live-search, Excel, navigation, PWA,
  error-localization, font and Playwright decisions.
- `data-model.md` defines the customer fields, the internal search text, the migration/backfill and
  validation rules.
- `contracts/customer-api.md`, `arabic-search.md`, `excel-arabic.md` and `ui-rtl.md` define the
  external and UI contracts.
- `quickstart.md` defines the runnable Arabic/RTL/search/Excel/PWA validation scenarios.

## Post-Design Constitution Re-check

PASS. House-number identity and normalization are unchanged; block is required and part of identity;
the 30 MB limit, Excel non-destructive rules, permissions, scoped links and backup behavior are
preserved. The feature adds presentation, one search column and browser tests.
