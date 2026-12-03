# Contract: Audit API

**Feature**: `008-admin-settings-audit` | **Date**: 2026-11-26

The audit trail is append-only. This contract exposes read access only; there is no create, update,
delete or purge endpoint for events.

## List events

`GET /api/audit/events`

- Authentication: signed-in administrator.
- Authorization: administrator role + `audit.view`.
- Query parameters:

| Parameter | Required | Meaning |
|---|---|---|
| `from` | no | Inclusive start date, `YYYY-MM-DD`, interpreted in the office's local date |
| `to` | no | Inclusive end date, `YYYY-MM-DD`, interpreted in the office's local date |
| `action` | no | Exact action code from the catalog |
| `actor` | no | Case-insensitive substring of actor username or full name |
| `page` | no | Default 1; >= 1 |
| `page_size` | no | Default 50; 1–200 |

- Response `200`:

```json
{
  "items": [
    {
      "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "occurred_at": "2026-11-26T10:15:00Z",
      "actor": {
        "user_id": "0f3e4c7a-5c1e-4f2b-9f53-2a3b4c5d6e7f",
        "username": "admin",
        "full_name": "مدير المكتب"
      },
      "action": "settings.updated",
      "entity": { "type": "settings", "id": "1" },
      "metadata": {
        "changed_fields": ["max_file_size_mb"],
        "app_name": "سجل العملاء",
        "app_short_name": "السجل",
        "allowed_extensions": [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".doc", ".docx", ".xls", ".xlsx"],
        "max_file_size_mb": 5
      },
      "source": { "ip": "192.168.1.20", "user_agent": "Mozilla/5.0 ..." }
    }
  ],
  "page": 1,
  "page_size": 50,
  "total": 128,
  "pages": 3
}
```

- For an unknown failed sign-in, `actor.user_id` is `null` and `actor.username` contains the attempted
  username; no password is recorded.
- `entity` is `null` for sign-in events.
- `source` fields may be empty strings when unavailable.
- Items are newest first by `occurred_at`, then `id`.
- `total` is the filtered count; `pages` is `ceil(total / page_size)` or 0.
- `422 validation_error` for: invalid date, `from` after `to`, unknown action, invalid page/page size.
- `401 not_authenticated`; `403 forbidden` (with `missing_permission`) for non-administrators.
- A page of 50 events at 10,000 stored events must return in under 2 seconds.

## Action catalog

Allowed `action` values (see `data-model.md` for metadata):

```
auth.login_succeeded
auth.login_failed
auth.password_changed
customer.created
customer.updated
customer.deleted
attachment.uploaded
attachment.deleted
import.started
import.completed
import.failed
user.created
user.updated
user.deleted
user.password_reset
branding.updated
branding.reset
settings.updated
```

## Write / mutation behavior

- `POST`, `PUT`, `PATCH` and `DELETE` on `/api/audit/events` (or any audit subpath) return `405` or
  `404`; no write route is registered.
- No application code path updates or deletes an event. A database trigger rejects direct `UPDATE`
  and `DELETE` and is covered by a test.
- No event contains customer notes, document contents, passwords, password hashes, session tokens or
  other secrets. A test samples every action and asserts those fields are absent.

## Sign-in event contract

- `auth.login_succeeded`: actor is the signed-in user; metadata `{ "outcome": "success" }`.
- `auth.login_failed`: actor id/full name are null; `actor.username` is the attempted username; metadata
  `{ "reason": "invalid_credentials" | "account_locked" }`.
- A failure for an unknown account and a wrong password are indistinguishable in the reason stored for
  the user-facing response; the admin-only audit may record the reason code.
- Sign-in audit writes are best effort: a failure to write an event does not block authentication. A
  data-changing action still rolls back if its audit write fails.
