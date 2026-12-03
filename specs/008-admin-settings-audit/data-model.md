# Data Model: Admin Settings & Audit

**Feature**: `008-admin-settings-audit` | **Date**: 2026-11-26
**Source**: `spec.md` and `research.md`; implementation details are in `plan.md`.

## Application Settings

One office-wide settings row. It is the source of truth for the app name and every attachment policy
check.

| Attribute | Type / rule | Notes |
|---|---|---|
| id | Small integer, primary key, exactly `1` | Singleton; DB check |
| app_name | String(60), required, trimmed | Default «سجل العملاء»; blank/control-only rejected; 1–60 characters |
| app_short_name | String(15), required, trimmed | Default «السجل»; 1–15 characters |
| allowed_extensions | JSON array of strings, required | Subset of the existing 11 extensions, lower-case with leading dot; deduplicated; base order preserved; at least one |
| max_file_size_bytes | Integer, required | Whole MB from 1–30; default 31,457,280 (30 MB); DB check between 1,048,576 and 31,457,280 |
| version | Integer, required | Starts at 1; increments on every effective save |
| updated_by | UUID, nullable FK to `users.id` `ON DELETE SET NULL` | Administrator who last saved |
| updated_at | Timestamp with time zone, required | Set on save |

**Defaults**: the current 11 extensions, 30 MB, Arabic name/short name. The service creates the row on
first read if missing; the migration does not seed. Existing installs therefore keep working.

**Validation**:
- `app_name` and `app_short_name` are stripped; blank or whitespace-only is rejected; control
  characters are rejected.
- Extensions must be in the existing catalog; unknown extensions are rejected; duplicates removed;
  the stored order follows the catalog, not the request.
- At least one extension must remain enabled.
- The maximum is a whole number of MB, 1–30 inclusive; bytes = MB × 1,048,576; 30 MB is the hard
  ceiling. Values above 30 are rejected; the previous setting remains.
- A save with no effective change does not increment `version` and creates no audit entry.
- Concurrent saves: the latest successful save wins; `version` increments; both are audited.

## Attachment policy

`FilePolicy` is derived from Application Settings:

| Field | Rule |
|---|---|
| allowed_extensions | The enabled subset, lower-case, with dot |
| max_file_size_bytes | Active lower-only limit |
| max_file_size_mb | Derived for messages/UI |

It is loaded once per upload request or import job and passed to:
- direct upload / scanner upload (`store_one`, `store_batch`);
- legacy file ingestion (`ingest_legacy_file`, `store_imported_file`);
- any future attachment path.

Direct and scanner uploads:
- extension must be enabled;
- file signature must match the extension;
- size must be `<= max_file_size_bytes`;
- rejection code `file_type_not_allowed` or `file_too_large`, with Arabic detail naming the active rule;
- no partial row/file is kept.

Legacy ingestion:
- missing, unsafe, disabled-type, oversized and duplicate files become import issues with Arabic
  messages; valid files/rows continue;
- the issue uses `file_type_not_allowed` / `file_too_large` and the active limit;
- existing attachments are never re-checked or removed when settings change.

The database attachment check remains `file_size_bytes <= 31,457,280`; the service enforces the lower
active limit. Existing rows above a newly lowered limit remain readable.

## Audit Event

An append-only record of one sign-in event or successful data change.

| Attribute | Type / rule | Notes |
|---|---|---|
| id | UUID, primary key, generated | |
| occurred_at | Timestamp with time zone, required, default now | Newest-first query; indexed |
| actor_user_id | UUID, nullable FK to `users.id` `ON DELETE SET NULL` | Null for unknown sign-in attempt/system action |
| actor_username | String(50), nullable | Snapshot at event time; attempted username for failed sign-in |
| actor_full_name | String(255), nullable | Snapshot at event time |
| action | String(64), required | From the action catalog below |
| entity_type | String(32), nullable | `customer`, `attachment`, `import_job`, `user`, `branding`, `settings`; null for sign-in |
| entity_id | String(64), nullable | Target identifier; settings/branding use `"1"` |
| metadata | JSON object, required, default `{}` | Minimal, non-sensitive fields only |
| source_ip | String(64), nullable | Request peer address; blank if unavailable |
| user_agent | String(512), nullable | Request user-agent, truncated; blank if unavailable |

**Immutability**: no application update/delete path. A PostgreSQL trigger rejects `UPDATE` and
`DELETE` on `audit_events`; a test proves it. No purge in 008.

**Indexes**:
- `occurred_at` (default newest-first page);
- `(action, occurred_at)`;
- `actor_username` and `(actor_username, occurred_at)`;
- `(entity_type, entity_id)`.

**Retention**: indefinite in this feature. The table is designed to grow and be paginated, not purged.

## Audit action catalog and metadata

Only successful data changes and sign-in events; rejected customer/upload validation attempts are not
audited. Metadata must never contain passwords, hashes, session tokens, customer notes or document
contents.

| Action | Entity | Metadata (maximum) |
|---|---|---|
| `auth.login_succeeded` | — | `{outcome: "success"}` |
| `auth.login_failed` | — | `{reason: "invalid_credentials" | "account_locked"}` |
| `auth.password_changed` | `user` | `{username}` |
| `customer.created` | `customer` | `{house_number, full_name}` |
| `customer.updated` | `customer` | `{house_number, changed_fields}`; no notes/values |
| `customer.deleted` | `customer` | `{house_number, attachment_count}` |
| `attachment.uploaded` | `attachment` | `{filename, size_bytes, mime_type, customer_id}` |
| `attachment.deleted` | `attachment` | `{filename, customer_id}` |
| `import.started` | `import_job` | `{filename}` |
| `import.completed` | `import_job` | `{filename, total_rows, created_count, updated_count, files_ingested_count, issues_count}` |
| `import.failed` | `import_job` | `{filename, error_code?, issues_count}` |
| `user.created` | `user` | `{username, role}` |
| `user.updated` | `user` | `{username, changed_fields}`; no password |
| `user.deleted` | `user` | `{username, role}` |
| `user.password_reset` | `user` | `{username}` |
| `branding.updated` | `branding` | `{changed_fields}` |
| `branding.reset` | `branding` | `{}` |
| `settings.updated` | `settings` | `{changed_fields, app_name, app_short_name, allowed_extensions, max_file_size_mb}` |

**Actor snapshot**: success actions store the current user id/username/full name. Failed sign-in stores
no user id and only the attempted username; a missing account is not revealed. Legacy import
completion stores the importer if that account still exists, otherwise a null actor id and the job
record already carries the importer reference.

**Source**: request peer IP and user-agent where available; blank fields are allowed. Sign-in audit is
best effort and does not block authentication. Data-changing actions are rolled back if their audit
entry cannot be written.

**Import volume**: one job-level event per start/complete/fail; attachment rows copied by the import
are counted in the job metadata, not logged individually. Direct and scanner uploads are logged per
stored file.

## Entity relationships

```text
User (1) ──< Audit Event (actor_user_id, nullable)
User (1) ──< Application Settings (updated_by, nullable)
Customer (1) ──< Attachment (existing; owning entity in audit metadata)
Import Job (existing) ──< import audit events (entity_id)
Branding (existing singleton) ──< branding audit events (entity_id "1")
```

## Migration outline

`0008_app_settings_audit`:
1. Create `app_settings` with the singleton check, defaults, FK and version check.
2. Create `audit_events` with the FK, metadata object check and indexes.
3. Create the `audit_events_no_mutation` function/trigger for update/delete.
4. No data seed; the service creates the default settings row lazily.
5. Downgrade drops the trigger/function, then the tables.

No existing table column changes are required. The attachment size check remains 30 MB; the 11
extension catalog remains the base list; the workbook import limit remains 50 MB / 50,000 rows.

## Activity query model

`GET /api/audit/events`:
- optional `from`/`to` inclusive dates (office-local date boundaries);
- optional `action` exact;
- optional `actor` case-insensitive substring on username/full name;
- `page` (default 1), `page_size` (default 50, max 200);
- newest first by `occurred_at` then `id`;
- response includes items, page, page_size, total, pages;
- no write/delete endpoint; the backend only reads.

At 10,000 events, the first page must return in under 2 seconds. The Activity screen displays times in
the office's local timezone in Arabic.

## Access model

- `settings.manage`: backend flag; Settings endpoints require administrator role **and** this
  permission (admin holds all).
- `audit.view`: backend flag; Activity endpoints require administrator role **and** this permission.
- The Settings and Activity screens are shown only to administrators under More.
- Flags are not added to the standard-user permission picker in 008; a standard user granted a flag by
  a direct API request still fails the administrator guard.

## Application settings public payload

`GET /api/settings/public` (no authentication; not sensitive):
`app_name`, `app_short_name`, `allowed_extensions`, `max_file_size_mb`, `max_file_size_bytes`, `version`,
`updated_at`.

Used by the SettingsProvider for the logo/title, upload `accept`, policy hint and scanner PDF maximum.
The manifest reads the same row on the server. A changed name requires an installed app to be removed
and re-added to refresh its installed label.
