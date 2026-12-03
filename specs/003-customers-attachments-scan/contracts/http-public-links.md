# Contract: Public Attachment Links

**Route**: `GET /f/{token}` | **Auth**: none | **Served by**: the backend, routed by Caddy

## Behaviour

- **200** returns the one attachment's bytes with:

  | Header | Value |
  |---|---|
  | `Content-Type` | Stored type from the validated upload (`application/pdf`, `image/jpeg`, etc.) |
  | `Content-Disposition` | `inline` for PDF/JPEG/PNG/WebP/TIFF; `attachment; filename="<original>"` for DOC/DOCX/XLS/XLSX |
  | `X-Content-Type-Options` | `nosniff` |
  | `Cache-Control` | `private, no-store` |
  | `Referrer-Policy` | `no-referrer` |

- **404** for an unknown, malformed, or deleted token. Response body is a minimal short text
  (`Not found`) with no customer name, id, file list, or error detail.
- There is no redirect to the sign-in page and no other endpoint reachable from a token.
- Directory listing, range over arbitrary files, and token guessing are not supported.

## Token

- 256 bits of randomness, URL-safe, 43 characters.
- Stored uniquely in `attachments.public_token`; never derived from the attachment id or filename.
- Valid for the life of the attachment; deleting the attachment invalidates it immediately.
- Persisted in the database, so restarts, rebuilds, and upgrades do not change it.

## Routing

Caddy must forward `/f/*` to the backend (alongside `/api/*`, `/healthz`, `/readyz`). Everything else
continues to the frontend. If the route is missing, Excel links would render the application shell
instead of the file.

## Non-goals

- No authentication, expiry, password, or one-time use in this phase.
- No listing of a customer's other attachments through a token.
- No administrative or user-management capability is exposed by this route.
