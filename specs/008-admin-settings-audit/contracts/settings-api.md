# Contract: Settings API

**Feature**: `008-admin-settings-audit` | **Date**: 2026-11-26

All payloads are JSON unless stated. The backend is the source of truth; the UI must not rely on its
own limits for enforcement.

## Public settings

`GET /api/settings/public`

- Authentication: none (the name and file policy are not sensitive; the login screen needs them).
- Response `200`:

```json
{
  "app_name": "سجل العملاء",
  "app_short_name": "السجل",
  "allowed_extensions": [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".doc", ".docx", ".xls", ".xlsx"],
  "max_file_size_mb": 30,
  "max_file_size_bytes": 31457280,
  "version": 1,
  "updated_at": "2026-11-26T10:00:00Z"
}
```

- Headers: `ETag: "<version>"`, `Cache-Control: no-cache`.
- `If-None-Match` with the current version returns `304` with no body.
- The default row is created lazily on first read.
- Extensions are lower-case with a leading dot, in the existing catalog order.

## Read settings (administrator)

`GET /api/settings`

- Authentication: signed-in administrator.
- Authorization: administrator role + `settings.manage`.
- Response `200`: the public fields plus `updated_by` (UUID or null) and `updated_by_name` (string or
  null).
- `401 not_authenticated` when signed out; `403 forbidden` (with `missing_permission`) otherwise.

## Update settings (administrator)

`PUT /api/settings`

- Authentication/authorization: same as read.
- Request body (all fields required):

```json
{
  "app_name": "سجل العملاء",
  "app_short_name": "السجل",
  "allowed_extensions": [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".doc", ".docx", ".xls", ".xlsx"],
  "max_file_size_mb": 5
}
```

- Response `200`: the updated public fields plus updater fields.
- `304` is not used for updates.
- A save with no effective change returns `200` with the current values and does not increment
  `version` or write an audit entry.
- On success: `version` increments, `updated_by`/`updated_at` are set, and a `settings.updated` audit
  event is written in the same transaction. If the audit insert fails, the save is rejected and no
  setting changes.
- Error `422 validation_error` with `context.errors` entries:

| Code | Field | Rule |
|---|---|---|
| `app_name_required` | `app_name` | Trimmed name is empty |
| `app_name_too_long` | `app_name` | More than 60 characters |
| `app_name_control_char` | `app_name` | Contains control characters |
| `app_short_name_required` | `app_short_name` | Trimmed short name is empty |
| `app_short_name_too_long` | `app_short_name` | More than 15 characters |
| `unknown_extension` | `allowed_extensions` | Not one of the existing 11 |
| `no_extensions` | `allowed_extensions` | Empty after deduplication |
| `invalid_max_file_size` | `max_file_size_mb` | Not a whole number from 1–30 |
| `max_file_size_above_ceiling` | `max_file_size_mb` | Above 30 |

- `403 forbidden` when the caller is not an administrator or lacks the flag; a standard user granted
  the flag by a direct request is still refused by the administrator guard.
- `401 not_authenticated` when signed out.

## Audit behavior

- `settings.updated` metadata includes `changed_fields` and the non-sensitive new values: `app_name`,
  `app_short_name`, `allowed_extensions`, `max_file_size_mb`.
- No password, note, document content or session value is stored.
- The admin page shows the installed-app warning after a name/short-name change: an installed app may
  keep its old label until removed and re-added.
