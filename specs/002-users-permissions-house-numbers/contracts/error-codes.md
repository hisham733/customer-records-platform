# Contract: Error Envelope & Codes

**Applies to**: all Phase 2 auth, user, status, and (from Phase 3) customer endpoints.

## Envelope

```json
{
  "detail": "Human readable explanation",
  "code": "machine_code",
  "context": {}
}
```

- `detail` is safe to show to the user and never contains a password, hash, token, or stack trace.
- `code` is stable; the frontend branches on it, not on `detail`.
- `context` carries structured extras (for example `missing_permission` or `locked_until`) and may be
  empty.

## Codes

| HTTP | Code | When | Context |
|---|---|---|---|
| 400 | `invalid_current_password` | Self password change used the wrong current password | — |
| 401 | `not_authenticated` | No session, expired session, or revoked session | — |
| 401 | `invalid_credentials` | Unknown username, wrong password, or inactive account at sign-in | — |
| 403 | `forbidden` | Authenticated but lacking the required permission | `missing_permission` |
| 403 | `password_change_required` | Session may only change password or sign out | `allowed` |
| 403 | `origin_mismatch` | Unsafe request's Origin/Referer does not match the site | — |
| 404 | `not_found` | Target user or record does not exist | — |
| 409 | `duplicate_house_number` | Canonical house number already exists | `existing_customer_id`, `existing_customer_name` |
| 409 | `username_taken` | Case-insensitive username already exists | `username` |
| 409 | `last_admin` | Change would leave zero active administrators | — |
| 422 | `validation_error` | Field validation failed | `errors` (field list) |
| 423 | `account_locked` | Account lockout is active | `locked_until` |

## Notes

- Sign-in failures for an unknown username, a wrong password, and an inactive account all return the
  same `invalid_credentials` body, so the endpoint does not disclose account existence.
- A locked account returns `account_locked`; lockout is an intentional, user-visible state.
- Validation errors keep the framework's standard field list inside `context.errors`, but the
  top-level shape is the same envelope.
- The Phase 1 probe endpoints are removed; requests to them return `404` per the framework.
