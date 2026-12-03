# Data Model: Backup Control & Status

**Feature**: `009-backup-control` | **Date**: 2026-11-26
**Source**: `spec.md` and `research.md`; implementation is in `plan.md`.

## Backup Settings

One office-wide automatic-backup policy. It is the source of truth for the schedule and retention once
the row exists.

| Attribute | Type / rule | Notes |
|---|---|---|
| id | Small integer, primary key, exactly `1` | Singleton; DB check |
| enabled | Boolean, required | Default true |
| schedule_time | String(5), required | `HH:MM`, 24-hour, default `02:00`; DB check `^([01][0-9]\|2[0-3]):[0-5][0-9]$` |
| retention_sets | Integer, required | Successful sets to keep; default 30; DB check 1–365 |
| version | Integer, required | Starts at 1; increments on effective save |
| updated_by | UUID, nullable FK `users.id` `ON DELETE SET NULL` | Administrator who last saved |
| updated_at | Timestamp with time zone, required | Set on save |

**Default and compatibility**
- Lazy creation on first read; the migration does not seed.
- Initial values come from `BACKUP_TIME` (or `02:00`), the preferred
  `BACKUP_RETENTION_SETS`, the legacy `BACKUP_RETENTION_DAYS` (interpreted as a set count), or 30.
- The database row becomes authoritative after creation; environment values are only the initial
  fallback.
- If the legacy key is the only value, it is not reinterpreted as calendar days.

**Validation**
- `schedule_time` must be a valid 24-hour `HH:MM`; invalid values are rejected with Arabic field errors.
- `retention_sets` must be a whole number 1–365 inclusive.
- A no-op save returns the current row without incrementing `version` or writing an audit event.
- The latest successful concurrent save wins; both saves are audited when effective.
- The backup directory is not a field in this table; it remains read-only from the installer environment.

## Backup Set Summary

The existing 005 host backup set, read-only to the app. The app never stores the dump or documents.

| Attribute | Source | Use |
|---|---|---|
| set_name | directory name `YYYY-MM-DD_HHMMSS` | Display |
| status | `manifest.json` | success/failed/partial; only successful sets count for health/retention |
| finished_at | manifest | Age and next-due calculations |
| app_version | manifest | Display |
| db_revision | manifest | Display/compatibility |
| database table_rows | manifest | Customer count summary |
| attachments file_count/size | manifest | Summary only |
| legacy_import file_count/size | manifest | Summary only |
| duration_seconds | manifest | Display |
| error | manifest/status | Failure summary; no file contents |

**Verification summary** (from `backup-status.json`): `set_name`, `status`, `checked_at`,
`database_dump_ok`, `attachments_ok`, `legacy_import_ok`, `manifest_ok`, `error`.
The app shows verification facts only; it does not read dump or attachment contents.

**Partial/lock state**
- A `.partial` directory or a fresh backup-root lock means an attempt is active.
- A lock older than 3 hours is stale; it produces a warning and is not silently treated as a valid run.
- Failed/partial sets remain on disk and are never deleted by retention.

## Scheduler Heartbeat

Written by `scripts/backup-due.ps1` on every 15-minute check.

| Attribute | Rule |
|---|---|
| schema_version | Integer, starts at 1 |
| checked_at | ISO timestamp with time zone |
| state | `idle`, `due`, `running`, `backed_up`, `disabled`, `error` |
| next_due_at | ISO timestamp or null when disabled |
| reason | Short machine/user-readable reason for idling/skipping |
| error | Short error summary or null |
| policy_version | The `backup_settings.version` used for this check |

The backend warns when this file is missing or `checked_at` is older than 30 minutes. It never trusts
the heartbeat as proof that a set exists; the set manifest remains authoritative.

## Status model

The status endpoint combines policy, set summaries, verification and heartbeat into one of exactly six
states. Precedence:

1. **running** — a fresh lock or partial set exists, even if the policy was just disabled.
2. **disabled** — automatic backup is off and no run is active.
3. **failed** — the latest attempt failed and is newer than the latest success.
4. **missing** — no successful set exists.
5. **stale** — the newest success is older than 26 hours.
6. **ok** — a recent successful set exists and verification is successful or only a non-fatal warning
   remains.

Scheduler missing/stale is a warning, not a replacement for the set state. Malformed/unreadable status
or manifest data produces a warning/error state; it is never reported as **ok**.

## Due rule

A backup is due when automatic backup is enabled and any is true:

- no successful set exists;
- the newest success is before today’s scheduled office-local time and now is at/after that time;
- the newest success is more than 26 hours old.

If the newest success is after today’s scheduled time, no backup is due until the next day. The host
tick computes this; the backend uses the heartbeat’s `next_due_at` when present and the same rule as a
fallback.

## Retention

- Keep exactly the newest `retention_sets` successful sets.
- Failed and partial sets are not counted and are not deleted by retention.
- Range 1–365; default 30.
- A retention of 30 leaves 30 successful sets, not 30 calendar days.

## Migration outline

`0009_backup_settings`:
1. Create `backup_settings` with the singleton check, defaults, schedule/retention checks, FK and
   version check.
2. No seed; the service creates the default lazily.
3. Downgrade drops the table.

No existing table or customer/attachment data changes. The backup directory remains on the host and is
mounted read-only for the status parser.

## Access and audit

- `backup.manage`: backend flag; settings read/write require administrator role **and** this flag.
- `backup.view`: backend flag; status requires administrator role **and** this flag.
- Backup page shown only to administrators under More; flags are not exposed in the standard-user
  permission picker.
- Effective policy changes write `backup.settings_updated` through the 008 audit service with actor,
  time and changed fields; status reads are not audited.
- No in-app run-now, restore, offsite action or backup-file browsing is part of this model.
