# Contract: Branding API

**Base path**: `/api/branding` (already proxied to the backend by Caddy’s `/api/*` matcher)

**Purpose**: Read the appearance for the sign-in screen and every session, serve the installable app’s manifest and icons, and let an administrator change the accent and logo. Reads are public and appearance-only; writes are administrator-only.

## Public reads (no session)

### `GET /api/branding`

Returns the current appearance metadata.

```json
{
  "accent_color": "#a84a26",
  "accent_color_dark": "#e08a5f",
  "accent_contrast": "#fff9f0",
  "accent_contrast_dark": "#1e1915",
  "logo_url": "/api/branding/logo.png?v=3",
  "icons": {
    "180": "/api/branding/icon-180.png?v=3",
    "192": "/api/branding/icon-192.png?v=3",
    "512": "/api/branding/icon-512.png?v=3",
    "maskable": "/api/branding/icon-maskable-512.png?v=3"
  },
  "version": 3,
  "updated_at": "2026-11-25T12:00:00Z",
  "is_default": false
}
```

**Conditional read**

- Response header `ETag: "<version>"` and `Cache-Control: no-cache`.
- A request with a matching `If-None-Match` receives `304 Not Modified` with no body.
- The frontend polls every 3 seconds and on tab focus; unchanged responses are 304s.

**Rules**

- No authentication. The sign-in screen needs the appearance before sign-in.
- The payload contains no user identity, customer data, counts, or settings.
- `logo_url` and icons always resolve, using the default assets when `is_default` is true.

### `GET /api/branding/logo.png?v=<version>`

The in-app logo as a PNG (custom 512×512 or the default mark). Used in the sign-in header and the app shell.

### `GET /api/branding/icon-180.png?v=<version>`

180×180 PNG for the Apple touch icon.

### `GET /api/branding/icon-192.png?v=<version>`

192×192 PNG for the manifest.

### `GET /api/branding/icon-512.png?v=<version>`

512×512 PNG for the manifest.

### `GET /api/branding/icon-maskable-512.png?v=<version>`

512×512 PNG with a safe-zone-padded mark; `purpose: "maskable"`.

### `GET /api/branding/apple-touch-icon.png`

180×180 PNG; points at the current logo. Served with `Cache-Control: no-cache` so a re-add after a logo change fetches the new icon.

### `GET /api/branding/manifest.webmanifest`

The installable app manifest, generated from the current branding. `Content-Type: application/manifest+json`; `Cache-Control: no-store`. See `contracts/pwa-manifest.md`.

**Image caching**

- Versioned image URLs: `Cache-Control: public, max-age=31536000, immutable`.
- `apple-touch-icon.png` is not versioned in the HTML: `Cache-Control: no-cache`.
- The manifest is never cached by the service worker and is network-only.

## Administrator writes

All write routes require the existing `admin` role (`require_admin`); a standard user receives `403` from the backend, not just hidden UI.

### `PUT /api/branding`

`multipart/form-data`:

| Field | Required | Rules |
|---|---|---|
| `accent_color` | no | `^#[0-9A-Fa-f]{6}$`; omitted keeps the current accent |
| `logo` | no | 512×512 PNG, ≤ 2 MB; must be sent with all four icons |
| `icon_180` | with `logo` | 180×180 PNG, ≤ 512 KB |
| `icon_192` | with `logo` | 192×192 PNG, ≤ 512 KB |
| `icon_512` | with `logo` | 512×512 PNG, ≤ 512 KB |
| `icon_maskable_512` | with `logo` | 512×512 PNG, ≤ 512 KB |

**Behavior**

- Accent-only save: keeps the current logo and icons.
- Logo save: replaces the logo and all four icons.
- Every successful save increments `version` by 1, sets `updated_by` and `updated_at`, and returns the public metadata object.
- The response is applied immediately by the administrator’s session; other sessions receive it from their next poll (within 5 seconds).

**Validation errors** (`422`, `code: "validation_error"` with `context.errors`):

- `invalid_accent_color` — not a six-digit hex value.
- `low_contrast_accent` — fails the light or derived dark contrast rule.
- `logo_missing_icons` — a logo was sent without the complete icon set.
- `invalid_logo_type` — not a PNG after rasterization.
- `invalid_logo_dimensions` — wrong width/height for the field.
- `logo_too_large` — over the size limit.
- `unsafe_logo` — an image could not be decoded safely.

A failed save changes nothing and does not increment the version.

### `DELETE /api/branding`

Resets to the default accent and clears the custom logo and icons. Increments `version`. Returns `204 No Content`.

## Error summary

| Status | Code | Meaning |
|---|---|---|
| 200 | — | Branding read or save succeeded |
| 204 | — | Reset succeeded |
| 304 | — | Branding unchanged (ETag match) |
| 403 | `forbidden` | Non-admin attempted a write or reset |
| 404 | `not_found` | Unknown image path |
| 422 | `validation_error` | Invalid color, contrast, logo, or icons |

## Non-goals

- No per-user or per-device branding.
- No raw SVG storage or serving.
- No customer data in any branding response.
- No live connection protocol; freshness comes from the 3-second ETag poll.
