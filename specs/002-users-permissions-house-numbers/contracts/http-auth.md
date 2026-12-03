# Contract: Authentication API

**Base URL**: `https://<SITE_ADDRESS>` (Caddy TLS)
**Cookie**: `records_session`

## Session cookie

| Attribute | Value |
|---|---|
| Name | `records_session` |
| Value | 256-bit random token, URL-safe |
| Path | `/` |
| HttpOnly | yes |
| Secure | yes |
| SameSite | `Lax` |
| Max-Age | 43200 seconds (12 hours) |

The server stores only the SHA-256 hash of the token. The cookie is cleared on sign-out, idle timeout,
absolute expiry, deactivation, and administrator password reset.

## POST `/api/auth/login`

Request:

```json
{ "username": "ali", "password": "correct horse battery" }
```

- Username is matched case-insensitively; leading/trailing whitespace is trimmed.
- Responses:
  - **200** — sets the session cookie and returns:

    ```json
    {
      "user": {
        "id": "uuid",
        "username": "ali",
        "full_name": "Ali bin Ahmad",
        "role": "user",
        "permissions": ["customers.view"],
        "is_active": true,
        "must_change_password": false
      }
    }
    ```

  - **401** `invalid_credentials` for unknown username, wrong password, or inactive account.
  - **423** `account_locked` with `context.locked_until` while lockout is active.
  - **422** `validation_error` for a missing field.
  - **403** `origin_mismatch` when the origin check fails.

## POST `/api/auth/logout`

- Deletes the current session row and clears the cookie.
- **204** with no body. Idempotent: a request without a valid session still returns 204.

## GET `/api/auth/me`

- **200** — the same user object as login.
- **401** `not_authenticated` when there is no valid session.
- While `must_change_password` is true, this endpoint is allowed (the UI needs it to route the user to
  the forced change screen); every other protected endpoint returns **403**
  `password_change_required`.

## POST `/api/auth/change-password`

Request:

```json
{ "current_password": "one-time-password", "new_password": "a longer replacement" }
```

- Requires a valid session.
- `new_password` must be at least 12 characters and must differ from the current password.
- On success: update the hash, set `must_change_password = false`, set `password_changed_at`, keep the
  current session, and delete every other session for that user.
- Responses:
  - **204** with no body.
  - **400** `invalid_current_password`.
  - **401** `not_authenticated`.
  - **422** `validation_error` for a short or unchanged password.
  - **403** `origin_mismatch`.

## Request origin check

Every unsafe method (`POST`, `PATCH`, `DELETE`) requires the `Origin` header (or `Referer` when
`Origin` is absent) to match the configured site address or the request host. A mismatch returns 403
`origin_mismatch` before any state change.
