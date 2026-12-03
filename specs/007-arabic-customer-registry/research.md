# Phase 0 Research: Arabic Customer Registry

**Feature**: `007-arabic-customer-registry` | **Date**: 2026-11-25

All Technical Context unknowns are resolved here. No `NEEDS CLARIFICATION` items remain.

## 1. Arabic-only UI and RTL

**Decision**: Arabic-only interface with a typed Arabic string catalog (`frontend/src/lib/strings.ts`), no language switch and no i18n library. Set `<html lang="ar" dir="rtl">` and use logical spacing/position utilities (`ps`, `pe`, `ms`, `me`, `start`, `end`) throughout the pages and components.

**Rationale**: One language, one catalog, no runtime switching, no new dependency. Logical utilities keep the RTL layout correct on phones and desktop. The catalog also gives the browser tests stable Arabic labels.

**Alternatives considered**: `react-i18next` (overhead and keys for a switch not in scope); English fallback (explicitly not wanted); browser auto-translation (unreliable and not part of the product).

## 2. Arabic typography and formatting

**Decision**: Self-host **Amiri** for headings and **IBM Plex Sans Arabic** for body text, copied from the existing people-registry `public/fonts` (both OFL). Use Arabic month names and Arabic-locale formatting, while keeping **Latin digits** for house numbers, counts and numeric data (`ar-MY-u-nu-latn` / explicit `numberingSystem`).

**Rationale**: Fonts must work offline on the LAN. House numbers are entered and imported as Western digits (`43-6`); converting them to Arabic-Indic digits would confuse matching, Excel and search. Arabic month names and locale wording still make dates read naturally.

**Alternatives considered**: system Arabic fonts (inconsistent across iOS/Android/Windows); full Arabic-Indic digits (breaks house-number entry/matching); a web font CDN (not LAN/offline).

## 3. Arabic search normalization

**Decision**: Add a pure `normalize_arabic(text)` helper and an internal `customers.search_text` column. Normalize: remove Arabic diacritics (`U+064B–U+0652`, `U+0670`), remove tatweel (`U+0640`), map `أ/إ/آ/ٱ` → `ا`, `ى` → `ي`, `ة` → `ه`, `ؤ` → `و`, `ئ` → `ي`, casefold Latin, collapse whitespace. Build `search_text` from name + block + canonical house number + raw house number + note and query it with `%normalized query%`.

**Rationale**: This makes `احمد` match `أحمد`, allows diacritic-free typing, and keeps one consistent search column for all four fields. At 8,000 rows a sequential normalized search is small; the existing ILIKE search was already well under one second.

**Alternatives considered**: PostgreSQL `unaccent` (does not handle Arabic letter variants); per-field OR queries with separate normalized columns (more columns and duplicated rules); a full-text Arabic dictionary (overkill for substring search at this scale); no normalization (the search would miss common Arabic spellings).

## 4. Live search on the customer list

**Decision**: Debounce the typed query (about 250 ms), cancel the previous request with `AbortController`, reset pagination when the query changes, and render only the latest response. Keep a visible Search button for Enter/keyboard users. Show a small loading state without clearing the previous results, and an Arabic empty state.

**Rationale**: The user asked for live results; cancellation prevents older responses from replacing newer ones. The API remains the existing `GET /api/customers?q=...&page=...` with normalized search, so 8,000-record performance is covered by one query.

**Alternatives considered**: submit-only search (rejected); no cancellation (race conditions and stale results); client-side filtering of all 8,000 rows (large bundle and stale data).

## 5. Arabic messages and validation

**Decision**: Arabic domain messages in the backend for duplicate house numbers, not-found, permissions, lockout, password, import issues and other user-facing errors. Keep stable `code`/`issue_type` values. Add a frontend Arabic code-to-message mapping and Arabic form validation so the interface never displays a raw English message; unknown codes fall back to an Arabic generic message.

**Rationale**: The UI is Arabic-only; the frontend must not leak framework/validation English. Stable codes keep the API testable and the mapping maintainable. Translating every framework validation message in Python is unnecessary for the UI contract.

**Alternatives considered**: translate all Pydantic messages server-side (larger, couples the API to framework internals); leave English details and rely on the frontend (must still cover every path, so mapping is required anyway).

## 6. Customer block field

**Decision (amended 2026-12-03)**: `customers.block` is a required `VARCHAR(100)`; expose it in the schemas, form, list/card, detail, import/export, search text and reconciliation. The unique identity is `(lower(trim(block)), canonical_house_number)`; the same house may exist in different blocks.

**Rationale**: The office asked for block as a customer field, but the house number is the stable identity. A nullable non-identifying block keeps the existing duplicate rules and avoids a constitution amendment.

**Alternatives considered**: block + house composite identity (rejected by the user); a separate block table (unnecessary for a free-text classification); storing block only in `extra_fields` (not first-class in form/search/export).

## 7. Excel and reconciliation in Arabic

**Decision**: Arabic export sheet names and headers, including block; Arabic import headers plus the existing English aliases; Arabic issue report and reconciliation report. Set the Excel sheet view right-to-left where the office expects it. Import keeps the existing non-destructive rules and issue codes.

**Rationale**: The office exchanges Arabic workbooks while old English-headed files still exist. Accepting both avoids a migration cliff; Arabic output is the new standard.

**Alternatives considered**: Arabic only (old files break); English only (rejected); separate import/export paths for each language (duplicated logic).

## 8. Navigation and home destination

**Decision**: Root redirects to `/customers`; Status moves to `/status` under More; add `/customers/new` and an Add tab. Primary mobile bar: Customers, Add, Scan, Excel, More. Desktop top bar: logo, Customers, Add, Excel, More/account menu. More contains Status, Users, Branding, Change password, Sign out and the install hint.

**Rationale**: The customer list is the daily home; Add becomes a first-class action; Status is an operational screen, not a primary daily destination.

**Alternatives considered**: keep Status in the bar (rejected by the user); Add only as a FAB (leaves no clear tab); a separate dashboard (not requested).

## 9. Installable app and app name

**Decision**: Arabic name «سجل العملاء», short Arabic name, Arabic description, `lang="ar"`, `dir="rtl"` in the manifest; keep the existing accent/logo and dynamic icons. The editable app name is feature 008. Update `index.html` title/Apple title and the manifest; re-add the installed app to refresh a changed installed name.

**Rationale**: The installable app should feel Arabic, and the existing branding/icon behavior from 006 is preserved. A fixed default name avoids introducing the settings feature early.

**Alternatives considered**: use the English name (rejected); make the app name editable now (scope creep; 008).

## 10. Fonts and assets

**Decision**: Copy the OFL fonts from the people-registry project into `frontend/public/fonts`, reference them in `@font-face`, and expose `font-sans`/`font-serif`/`font-mono` in Tailwind. Do not use a network font.

**Rationale**: Consistent Arabic typography offline, with no internet dependency.

**Alternatives considered**: CDN fonts (breaks offline/LAN); system fonts (inconsistent).

## 11. Browser acceptance

**Decision**: Add `@playwright/test` as a dev dependency with a config for the real stack (`E2E_BASE_URL`, `ignoreHTTPSErrors`, Arabic locale) and tests for sign-in, RTL, navigation, live search, four-field create/edit, Arabic Excel/headers, PWA manifest and mobile viewport. Test data is created through the UI/API and cleaned up.

**Rationale**: jsdom cannot verify real RTL layout, camera/install behavior or the actual phone-sized rendering. Playwright gives a real browser acceptance layer.

**Alternatives considered**: only Vitest/jsdom (cannot prove RTL/install); manual-only QA (repeated on every change).

## 12. Data migration and backfill

**Decision**: Add a migration for `block` and `search_text`; backfill `search_text` for existing customers with an idempotent CLI (`python -m app.tools.backfill_search_text`) after the migration. New and updated customers compute `search_text` in the service. No identity or attachment migration.

**Rationale**: Existing records (including the 8,000 scale data) must become searchable without a long-running migration; the CLI can be re-run safely. The unique house-number constraint is untouched.

**Alternatives considered**: backfill inside the migration (long transaction/Lock risk); compute search text on every read (slow and repeated); no backfill (existing records unsearchable by Arabic variants).

## 13. Documentation

**Decision**: Admin and Staff guides in Arabic; installation/runbook/evidence documents remain English for the installer and handover.

**Rationale**: Matches the user split: Arabic office users, English installer/build team.

**Alternatives considered**: Arabic everything (installer docs are for the builder); English guides (office users are Arabic).
