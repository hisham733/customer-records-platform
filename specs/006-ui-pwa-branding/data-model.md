# Phase 1 Data Model: Classic Warm UI, Installable PWA & Custom Branding

**Feature**: `006-ui-pwa-branding` | **Date**: 2026-11-25

## Branding Profile

One row per installation. It holds the appearance the whole office sees: the accent color and the logo used in-app and as the home-screen icon. There is no per-user or per-device branding.

| Field | Type | Null | Default | Rules |
|---|---|---|---|---|
| `id` | smallint | no | `1` | Primary key; check `id = 1` (singleton) |
| `accent_color` | varchar(7) | no | `#A84A26` | Must match `^#[0-9A-Fa-f]{6}$`; must pass contrast validation |
| `logo_png` | bytea | yes | `null` | Normalized 512×512 PNG; `null` means the default mark |
| `icon_180` | bytea | yes | `null` | 180×180 PNG for the Apple touch icon; required when `logo_png` is set |
| `icon_192` | bytea | yes | `null` | 192×192 PNG; required when `logo_png` is set |
| `icon_512` | bytea | yes | `null` | 512×512 PNG; required when `logo_png` is set |
| `icon_maskable_512` | bytea | yes | `null` | 512×512 PNG with safe-zone padding; required when `logo_png` is set |
| `version` | integer | no | `1` | Positive; increments by 1 on every save or reset |
| `updated_by` | uuid | yes | `null` | FK to `users.id`, `ON DELETE SET NULL`; the administrator who last changed it |
| `updated_at` | timestamptz | no | `now()` | Set to `now()` on every change |

### Constraints and validation

- **Singleton**: the migration seeds `id = 1`, and writes always update that row.
- **Color format**: six-digit hex, case-insensitive, stored lower-case.
- **Contrast**: relative luminance per WCAG 2.1.
  - The chosen accent must reach 4.5:1 against the light surface for normal text.
  - A derived dark accent (same hue, adjusted lightness) must reach 4.5:1 against the dark surface.
  - A readable `accent_contrast` (near-white `#FFF9F0` or near-black `#1E1915`) is chosen for text on filled light-mode accent controls, and `accent_contrast_dark` for the derived dark accent.
  - Presets are validated at development time and offered in the admin UI.
- **Logo and icons**:
  - Accepted uploads in the browser: PNG, JPEG, SVG; the client rasterizes them.
  - Stored and served: PNG only.
  - Exact dimensions: 180, 192, 512, and a 512 maskable.
  - PNG signature and IHDR dimensions are checked server-side.
  - Limits: each icon ≤ 512 KB; normalized logo ≤ 2 MB; the original upload is never stored or served.
  - If a logo is present, all four icons must be present; a partial set is rejected.
- **Version**: increments on every successful save or reset; used for ETag and icon URLs (`?v=<version>`). It is never reused after a reset.
- **Authorization**: writes and resets require the `admin` role via `require_admin`; reads are public and return appearance only.

### State transitions

```text
Default (version 1, accent #A84A26, no custom logo)
   │ admin saves accent only
   ▼
Custom accent (version +1, logo unchanged)
   │ admin uploads logo + icons
   ▼
Custom accent + logo (version +1)
   │ admin resets
   ▼
Default (version +1, accent #A84A26, custom logo cleared)
```

A failed validation changes nothing and does not increment the version.

### Defaults

- Accent `#A84A26`; derived dark accent computed from it.
- No custom logo; the API serves committed default PNG icons and a default logo.
- Version `1`; `updated_by` null; `updated_at` at migration time.

### Backup, restore, and scale

- The row and its blobs live in PostgreSQL, so the existing `pg_dump` backup and `restore.ps1` include them with no script changes.
- Data volume: one row; logo ≤ 2 MB and four icons ≤ 512 KB each, negligible beside attachments.
- No relationship to customers, attachments, imports, or sessions beyond the `updated_by` reference to a user.

## Public read model

`GET /api/branding` returns appearance metadata only:

| Field | Meaning |
|---|---|
| `accent_color` | The light-mode accent |
| `accent_color_dark` | The derived dark-mode accent |
| `accent_contrast` | Readable text color on filled light-mode accent controls |
| `accent_contrast_dark` | Readable text color on filled dark-mode accent controls |
| `logo_url` | `/api/branding/logo.png?v=<version>` (custom or default) |
| `icons` | Versioned URLs for 180, 192, 512, and maskable 512 |
| `version` | Current version, also used as the ETag |
| `updated_at` | Last change time |
| `is_default` | True when no custom logo is stored |

The update time is safe to expose; the updating administrator’s identity is not part of the public payload.
