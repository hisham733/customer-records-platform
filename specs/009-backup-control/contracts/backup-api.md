# Contract: Backup API

**Feature**: `009-backup-control` | **Date**: 2026-11-26

All payloads are JSON. The backend is the source of truth for the saved policy; the host runner and
status parser use the same values. No endpoint accepts a backup directory path or starts/restores a
backup.

## Read backup settings

`GET /api/backup/settings`

- Authentication: signed-in administrator.
- Authorization: administrator role + `backup.manage`.
- Response `200`:

```json
{
  "enabled": true,
  "schedule_time": "02:00",
  "retention_sets": 30,
  "version": 1,
  "updated_at": "2026-11-26T10:00:00Z",
  "updated_by": null,
  "updated_by_name": null
}
```

- The row is created lazily with the configured/default values if missing.
- `401 not_authenticated`; `403 forbidden` with `missing_permission` for non-administrators.

## Update backup settings

`PUT /api/backup/settings`

- Authentication/authorization: same as read.
- Request body:

```json
{
  "enabled": true,
  "schedule_time": "02:00",
  "retention_sets": 30
}
```

- Response `200`: the saved settings (same shape as read).
- A no-op save returns current values without incrementing `version` or writing an audit entry.
- On success: increment `version`, set updater/time, and write `backup.settings_updated` in the same
  transaction. If the audit write fails, the save is rejected and no policy changes.
- Error `422 validation_error` with `context.errors`:

| Code | Field | Rule |
|---|---|---|
| `invalid_schedule_time` | `schedule_time` | Must be 24-hour `HH:MM` |
| `invalid_retention_sets` | `retention_sets` | Whole number 1–365 |
| `missing_field` | any | Required field missing |

- `403 forbidden` for non-administrators; `401 not_authenticated`.

## Read backup status

`GET /api/backup/status`

- Authentication/authorization: administrator + `backup.view`.
- Response `200` (also for missing/failed backup conditions; the state carries the result):

```json
{
  "state": "ok",
  "enabled": true,
  "schedule_time": "02:00",
  "retention_sets": 30,
  "backup_root": "/data/backups",
  "read_only": true,
  "next_due_at": "2026-11-27T02:00:00+08:00",
  "last_success": {
    "set_name": "2026-11-26_020000",
    "finished_at": "2026-11-26T02:04:12Z",
    "age_hours": 8.2,
    "app_version": "0.2.0",
    "db_revision": "0009",
    "customers": 8000,
    "attachments": 12000,
    "legacy_files": 40,
    "duration_seconds": 252,
    "verified": true
  },
  "last_attempt": {
    "set_name": "2026-11-26_020000",
    "status": "success",
    "finished_at": "2026-11-26T02:04:12Z",
    "error": null,
    "checks": {
      "database_dump_ok": true,
      "attachments_ok": true,
      "legacy_import_ok": true,
      "manifest_ok": true
    }
  },
  "scheduler": {
    "checked_at": "2026-11-26T10:15:00Z",
    "age_minutes": 2,
    "state": "idle",
    "next_due_at": "2026-11-27T02:00:00+08:00",
    "reason": "not_due",
    "error": null,
    "policy_version": 1,
    "stale": false
  },
  "warnings": []
}
```

- `last_success` and `last_attempt` are null when unavailable.
- `state` is exactly one of `ok`, `stale`, `failed`, `missing`, `running`, `disabled` with the
  precedence in `data-model.md`.
- `last_success.verified` is true only when the verification summary for that set is `ok`.
- `warnings` are objects with a stable `code` and Arabic `message`; examples: `stale_scheduler`,
  `missing_backup`, `failed_backup`, `verification_failed`, `stale_lock`, `status_unreadable`.
- The endpoint returns summaries only. It never lists files, reads dump/document contents, or returns
  a host path beyond the read-only mount name.
- `401 not_authenticated`; `403 forbidden` (with `missing_permission`) for non-administrators.
- A malformed/missing status file produces `missing`/warnings, never a false `ok`.

## No action endpoints

- No `POST /api/backup/run`, no restore endpoint, no offsite endpoint, no file browser endpoint.
- Manual backup, restore, offsite and restore-drill remain the documented host scripts.

## Audit

`backup.settings_updated` metadata contains `changed_fields`, `enabled`, `schedule_time` and
`retention_sets`. It contains no backup file contents, credentials or customer data.
