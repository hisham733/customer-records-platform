# Contract: User Management API

**Base URL**: `https://<SITE_ADDRESS>`
**Access**: every endpoint in this file requires an authenticated **administrator** session. A standard
user receives **403** `forbidden`; no session receives **401** `not_authenticated`; an administrator
with a forced password change receives **403** `password_change_required`.

## User object (never includes password material)

```json
{
  "id": "uuid",
  "username": "ali",
  "full_name": "Ali bin Ahmad",
  "role": "user",
  "permissions": ["attachments.view", "customers.view", "customers.edit"],
  "is_active": true,
  "must_change_password": false,
  "failed_login_count": 0,
  "locked_until": null,
  "created_at": "2026-11-23T12:00:00+08:00",
  "updated_at": "2026-11-23T12:05:00+08:00",
  "created_by": "uuid-or-null",
  "updated_by": "uuid-or-null"
}
```

`permissions` is returned in canonical order (see `permissions-matrix.md`). Administrators always
return `[]` because they hold every permission implicitly.

## GET `/api/users`

- Optional query: `q` (matches username or full name, case-insensitive), `role`
  (`admin`|`user`), `is_active` (`true`|`false`).
- **200** `{ "users": [ <user>, ... ] }`, ordered by username.
- **422** `validation_error` for an unknown `role`/`is_active` value.

## POST `/api/users`

Request:

```json
{
  "username": "ali",
  "full_name": "Ali bin Ahmad",
  "role": "user",
  "permissions": ["customers.edit"],
  "password": "initial password"
}
```

- Creates the account with `must_change_password = true`.
- `permissions` are normalized: unknown names are rejected, duplicates removed, canonical order
  applied, and view grants added automatically (FR-025).
- For `role = admin`, a non-empty `permissions` value is rejected with 422; administrators hold all.
- Responses:
  - **201** — the created user object.
  - **409** `username_taken`.
  - **422** `validation_error` (username format, password under 12 characters, unknown permission).

## PATCH `/api/users/{id}`

Partial update; send only the fields to change:

```json
{ "full_name": "Ali Ahmad", "role": "user", "is_active": false, "permissions": ["customers.view"] }
```

- Body may include any subset of `full_name`, `role`, `is_active`, `permissions`.
- Changing `is_active` to false deletes all sessions for that user.
- Changing `role` to `admin` clears `permissions`; changing to `user` starts from `[]` unless
  `permissions` is supplied.
- Responses:
  - **200** — the updated user object.
  - **404** `not_found`.
  - **409** `last_admin` when the change would demote or deactivate the final active administrator.
  - **422** `validation_error`.
  - **403** `forbidden` / `password_change_required` as above.

## DELETE `/api/users/{id}`

- Permanently removes the account. Sessions cascade; `created_by`/`updated_by` references become null.
- Responses:
  - **204** with no body.
  - **404** `not_found`.
  - **409** `last_admin` when the target is the final active administrator.
  - **403** as above.

## POST `/api/users/{id}/reset-password`

Request:

```json
{ "new_password": "replacement password" }
```

- Sets the new hash, `must_change_password = true`, and deletes all of the target user's sessions.
- The administrator's own session is unaffected.
- Responses:
  - **204** with no body.
  - **404** `not_found`.
  - **422** `validation_error` (under 12 characters).
  - **403** as above.

## Permission normalisation rules (all write endpoints)

1. Reject any value outside the nine flags with `422`.
2. De-duplicate.
3. Add the matching view flag for the actions defined in FR-025.
4. Store and return in canonical order.
5. For administrators, ignore input and store `[]`.
