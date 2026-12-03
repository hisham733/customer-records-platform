# Research: Admin Console — Settings & Audit

**Feature**: `008-admin-settings-audit` | **Date**: 2026-11-26

All unknowns are resolved from the spec, the existing system and the conversations around features
007–010. No external research dependency is required.

## 1. Settings storage and delivery

**Decision**: Store one row in a new `app_settings` singleton table (`id = 1`) with the Arabic app name,
short name, enabled extension list, maximum file size in bytes, version, and who/when last changed it.
Create the default row lazily, like branding. Read the policy in the request or import job that needs
it; do not add a process-wide cache.

**Rationale**: The office has one policy and one database. PostgreSQL already survives rebuilds and is
visible to every backend worker. A lazy singleton keeps the migration safe and lets the existing
branding pattern be reused. Reading a one-row table per upload/import is negligible; avoiding a cache
avoids multi-worker invalidation bugs.

**Alternatives considered**:
- Environment variables — require an edit + rebuild/restart and cannot be edited in the app.
- A local JSON file — another persistent store, container-path coupling, and no transaction with audit.
- A global in-process cache — stale policy across workers and extra invalidation complexity.

## 2. Shared file policy

**Decision**: Introduce a `FilePolicy` value (allowed extensions + maximum bytes) built from
`app_settings`. Replace direct uses of the old 30 MB constant in upload, scanner and legacy ingestion
with this policy; keep 30 MB as the constitutional hard ceiling and as the attachment DB check. The
policy is loaded once per request/import job and passed down. Existing files are never re-validated on
download.

**Rationale**: The spec requires the same rule on every surface. Passing one object prevents upload
(the API) and legacy import (the background job) from disagreeing. Keeping the DB/constraint ceiling at
30 MB preserves the constitution while the settings value can only be lower.

**Alternatives considered**:
- Per-surface settings lookups — several sources of truth and possible partial enforcement.
- Changing the database check to the dynamic value — a range check cannot reference a singleton
  setting without a trigger, and raising above 30 MB would require a constitution amendment.
- Re-validating existing files when settings change — would hide/delete data and violate the
  non-destructive rule.

## 3. Migration and defaults

**Decision**: Migration `0008_app_settings_audit` creates `app_settings` and `audit_events`, seeds
nothing, and relies on the service to create the default settings row on first read. Defaults are the
current Arabic name «سجل العملاء», short name «السجل», all 11 existing extensions, and 30 MB.

**Rationale**: A lazy default keeps existing installs working even if the service is called before the
admin opens Settings, and avoids a migration that needs a user row or hard-coded environment values.

**Alternatives considered**:
- Seed in the migration — adds deployment coupling and a second place to update defaults.
- No defaults — every existing upload path would break until an admin visits Settings.

## 4. Audit storage and transaction boundary

**Decision**: Add an `audit_events` table with actor snapshot, action, entity type/id, minimal
metadata, source IP, user agent and timestamp. A service `audit.record(...)` adds the row inside the
same session as the data change; the caller commits both. If the audit insert fails, the data change
rolls back. Sign-in auditing is the exception: it is best effort and uses a separate short transaction
so an audit outage cannot block sign-in.

**Rationale**: FR-020 requires a data change to be rejected if its audit entry cannot be written.
Sign-in availability is more important than fail-closed behavior, and the spec explicitly permits the
best-effort exception. Sign-in rows are independent of the session transaction.

**Alternatives considered**:
- Middleware-only audit — cannot capture changed field names/entity ids before commit reliably and
  cannot roll back with the action.
- A separate audit database/service — adds an external dependency and a distributed transaction.
- Fail-closed sign-in — an audit outage would lock the office out.

## 5. Append-only enforcement

**Decision**: Add a PostgreSQL trigger that rejects `UPDATE` and `DELETE` on `audit_events`, in
addition to exposing no write/delete API and no model mutation path. Include a test that a direct SQL
update/delete fails.

**Rationale**: The spec says the application cannot edit or delete entries; the trigger proves it even
if a future code path or console query is used.

**Alternatives considered**:
- Application discipline only — cannot be verified against direct SQL and is easy to regress.
- Database role separation — heavier operationally for this single-service LAN app; the trigger is
  sufficient.

## 6. Audit coverage and action catalog

**Decision**: Record these actions:

`auth.login_succeeded`, `auth.login_failed`, `auth.password_changed`,
`customer.created`, `customer.updated`, `customer.deleted`,
`attachment.uploaded`, `attachment.deleted`,
`import.started`, `import.completed`, `import.failed`,
`user.created`, `user.updated`, `user.deleted`, `user.password_reset`,
`branding.updated`, `branding.reset`,
`settings.updated`.

Record only successful data changes. Do not record rejected customer/upload validation attempts,
customer reads/searches, attachment opens, public-link views or sign-out. Direct/scanner uploads create
one `attachment.uploaded` event per stored file; legacy import files are counted in the job-level
`import.*` event instead of thousands of attachment events.

**Rationale**: This matches the clarified spec, keeps Activity focused and avoids an audit volume
problem on 8,000-row imports.

**Alternatives considered**:
- Auditing every rejected attempt — high volume and mostly validation noise.
- Auditing reads — high volume and privacy sensitivity; explicitly out of scope.
- Auditing every legacy file — a single import could create thousands of rows.

## 7. Metadata minimization

**Decision**: Store only what the Activity screen needs:
- customer: canonical house number + changed field names; delete adds attachment count; never notes.
- attachment: filename, size, MIME type, owning customer id; never bytes.
- import: filename, counts, issue count, error code/message summary; never row data.
- user: username, role and changed field names/permissions; never password hashes/passwords.
- branding/settings: changed field names and non-sensitive new values (for settings: app name, short
  name, extensions, max MB); never image bytes.
- sign-in failure: attempted username, outcome/reason; never password.

**Rationale**: Activity must identify the target and change without duplicating customer/document
content. It satisfies the spec's prohibition on notes, document contents, passwords and session
secrets.

**Alternatives considered**:
- Store full before/after snapshots — duplicates sensitive customer/document data.
- Store only the entity id — the Activity screen would not be usable without extra lookups.

## 8. Activity query and pagination

**Decision**: `GET /api/audit/events` supports optional `from`, `to` (inclusive dates), `action`,
`actor` (case-insensitive substring on username/full name), `page` and `page_size` (default 50, max
200). Return newest first, with total/pages. Index `occurred_at`, `action`, `actor_username` and
`(entity_type, entity_id)`; use a descending `occurred_at` index for the default view. No purge in 008.

**Rationale**: Indexed filters meet the 10,000-event target and keep the append-only table simple. A
substring actor filter is more useful than exact username when the admin only remembers a name.

**Alternatives considered**:
- Full-text search — unnecessary for 10k events and a larger index.
- Default 30-day window — hides older accountability entries; make dates optional instead.
- Cursor pagination — more complex; offset pagination is adequate at this scale.

## 9. Access control

**Decision**: Add `settings.manage` and `audit.view` to the backend permission catalog and protect the
APIs with an administrator guard plus the explicit permission. The UI shows Settings/Activity only to
administrators. Flags are not added to the standard-user permission picker in this feature; a standard
user granted a flag through a direct API request still fails the administrator guard.

**Rationale**: The spec says administrator-only but also asks for explicit permissions. The double
guard makes both true and leaves room for a later role expansion without weakening 008.

**Alternatives considered**:
- Permission-only access — a standard user could reach settings/audit, contradicting the spec.
- Admin-role-only without flags — loses the explicit permission requirement.

## 10. Dynamic app name and file rules in the frontend

**Decision**: Add `GET /api/settings/public` (no authentication; app name, short name, extension list,
max MB, version) and a `SettingsProvider` that polls it every 3 seconds and exposes `useSettings()`.
Use it for the logo/app name, `document.title`, upload `accept`, policy hint, and scanner PDF max. The
manifest reads the same settings row on the server. The default static `index.html` title stays the
Arabic default.

**Rationale**: The app name and file rules are not secret, and the login screen and upload picker need
them before an administrator screen is opened. Polling matches the existing branding behavior and
meets the 5-second update target. The manifest must be server-rendered for installation.

**Alternatives considered**:
- Authenticated-only settings — login logo and first upload picker would be stale.
- Add settings to the branding payload — works but couples two independently changing concepts.
- Long-lived cache — installed/name changes would be stale; brand polling already uses 3 seconds.

## 11. UI placement and Arabic strings

**Decision**: Add `/settings` and `/activity` routes, shown under More for administrators, with
ProtectedRoute admin-only. Settings form: app name, short name, extension checkboxes, max MB input,
save, installed-app warning. Activity: date-from/date-to, action select, actor input, filter/reset,
table, pagination. Add all labels/errors to the Arabic catalog and reuse `errorMessage`.

**Rationale**: More is the existing home for administrative destinations after 007. Keeping the
Activity form simple avoids a second navigation layer and works at 320 px.

**Alternatives considered**:
- A single combined Admin page — mixes configuration and log, harder to filter/page.
- Desktop-only tables — phone-first office use requires a responsive Activity view.

## 12. Testing strategy

**Decision**: Keep the existing three layers:
- Backend: unit (settings validation/policy, metadata), contract (permissions, API shapes), integration
  (upload/scanner/legacy boundaries, audit coverage, append-only, filters, 10k page).
- Frontend: Vitest/Testing Library for form validation, provider name/policy, Activity filters,
  upload accept, scanner max.
- Playwright: admin changes name/size/type, sees the name and manifest, oversized upload rejected,
  Activity shows the settings change; regression for Arabic registry/live search/Excel/PWA.

**Rationale**: The feature crosses API, file storage, background import and UI; each layer needs its
own proof. The 30 MB/downward boundary is best proven with integration tests and a browser journey.

**Alternatives considered**:
- Unit tests only — cannot prove the browser file picker, manifest or Activity UI.
- Playwright only — slow and poor at boundary/transaction coverage.

## Resolved unknowns

| Technical Context item | Resolution |
|---|---|
| Settings storage | PostgreSQL singleton; no env edit |
| File policy sharing | `FilePolicy` built from settings; one per request/job |
| Audit transaction | Same session/commit as data changes; best-effort sign-in |
| Append-only | No write API + database trigger |
| Activity filters | Date range, action, actor; offset pagination |
| Access control | Admin role + explicit flags |
| App name propagation | Public settings + provider polling + server manifest |
| Tests | pytest + Vitest + Playwright |
