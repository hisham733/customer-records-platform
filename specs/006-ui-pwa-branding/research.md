# Phase 0 Research: Classic Warm UI, Installable PWA & Custom Branding

**Feature**: `006-ui-pwa-branding` | **Date**: 2026-11-25

All Technical Context unknowns are resolved here. No `NEEDS CLARIFICATION` items remain.

## 1. Classic Warm design tokens

**Decision**: A warm, paper-like palette with a terracotta default accent and classic serif headings.

- Light: background `#F7F1E6` (cream), surface `#FFF9F0` (paper), elevated `#FFFCF6`, text `#2B2622` (deep warm charcoal), muted `#6F6257`, border `#E7DCCB`, default accent `#A84A26` (terracotta), secondary `#C98A3E` (amber).
- Dark: background `#1E1915`, surface `#27211C`, elevated `#312A23`, text `#F3EADF`, muted `#B8A99A`, border `#3E352C`.
- Status: success `#3F7A5B`, warning `#B07A1E`, danger `#A33A2A`, info `#3E6B8A`, each with a light/dark pair.
- Type: headings in a classic serif stack (`Georgia`, `Iowan Old Style`, `Palatino Linotype`, serif); body in the system sans stack; house numbers in the monospace stack.
- Shape: 12–20 px radii, soft shadows, thin warm borders.

**Rationale**: “Classic Warm” reads as a calm office ledger rather than a generic SaaS dashboard; it suits the customer-records domain and stays legible on phones.

**Alternatives considered**: cool slate/blue (current; rejected as cold and generic); Material filled surfaces (rejected as less “classic”); paper texture images (rejected for weight and contrast risk).

## 2. Navigation and app shell

**Decision**: One responsive shell. On phones, a fixed bottom bar: Customers, Scan, Excel Sync, Status, More. More contains Users (admin), Branding (admin), Change password, Sign out, and the install hint. On desktop, the same destinations appear in a top bar with overflow for admin items. `react-router` `NavLink` drives active state; admin-only items are filtered by role.

**Rationale**: Matches the clarified navigation and keeps every page reachable without a second build. A five-item bottom bar with More is a familiar mobile pattern and leaves room for admin-only entries.

**Alternatives considered**: a hamburger drawer as primary navigation (poor discoverability); five fixed tabs including Users (would hide for standard users and shift the bar); a separate mobile app (out of scope).

## 3. PWA build tooling

**Decision**: `vite-plugin-pwa` with the `generateSW` strategy, `registerType: 'autoUpdate'`, and Workbox navigation fallback for the SPA shell. The plugin's own manifest generation is disabled (`manifest: false`); the manifest is served dynamically by the backend.

**Rationale**: Integrates with the existing Vite build, generates the service worker and registration, and keeps the shell versioned and cache-safe. It is widely used and avoids hand-writing Workbox configuration.

**Alternatives considered**: a hand-written service worker (more control, more risk); no service worker (Android installability is unreliable and the shell would not be cached); a separate PWA framework (unnecessary migration).

## 4. Dynamic manifest and home-screen icons

**Decision**: Serve the manifest and all icon sizes from the backend under `/api/branding/`, which Caddy already proxies:

- `GET /api/branding/manifest.webmanifest` — generated from the current branding, with versioned icon URLs.
- `GET /api/branding/icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `logo.png`, `apple-touch-icon.png`.
- Icon URLs include `?v=<version>` and are served with immutable caching; the manifest itself is `no-store`.
- `index.html` links the manifest to `/api/branding/manifest.webmanifest` and the Apple touch icon to `/api/branding/apple-touch-icon.png` with no-cache semantics.

**Rationale**: A static manifest would freeze the packaged icon. Serving the manifest and icons from the branding API lets the uploaded logo become the home-screen icon when the user removes and re-adds the app, satisfying the clarified icon requirement without a proxy change.

**Alternatives considered**: a static manifest with packaged icons (rejected: breaks the custom icon requirement); a dynamic manifest served by the frontend nginx (would need a backend proxy or build-time generation; unnecessary); changing the installed icon in place (not reliably supported by iOS or Android).

## 5. Branding storage: database bytes

**Decision**: One singleton `branding` row in PostgreSQL stores the accent color, a normalized 512×512 logo PNG, four icon PNGs, a version counter, the updating administrator, and the update time.

**Rationale**: The existing `backup.ps1`/`restore.ps1` already dumps and restores the database, so branding is backed up and restored without touching the backup scripts or adding a bind mount. One row makes updates atomic and versioning simple.

**Alternatives considered**: a new `DATA_ROOT/branding` folder (requires backup/restore and preflight changes, and risks a logo without its database record); storing only a file path (same risk); storing in browser storage (not central, not shared).

## 6. Logo upload and icon generation

**Decision**: The browser accepts PNG, JPEG, or SVG, draws the image to a canvas, and produces square PNGs at 180, 192, 512, and a 512 maskable variant with safe-zone padding. It uploads the normalized 512 logo and the four icons. The backend validates PNG magic bytes, exact dimensions, and size limits; the raw SVG is never stored or served.

**Rationale**: Canvas rasterization supports all three accepted formats without adding Pillow, cairosvg, or system libraries to the backend image. Never serving the raw SVG removes script-in-SVG risk. Client-generated exact sizes keep the backend small.

**Alternatives considered**: server-side Pillow for PNG/JPEG and cairosvg for SVG (adds system dependencies and image size); accepting only PNG (rejects the clarified SVG/JPEG support); storing and serving the raw SVG (security risk).

## 7. Live branding propagation

**Decision**: A public `GET /api/branding` returns appearance metadata with a version-based ETag. The frontend polls every 3 seconds, immediately on tab focus, and applies CSS variables and the versioned logo URL when the version changes. The administrator’s own session applies the save response immediately.

**Rationale**: The payload is tiny and mostly 304s, meeting the 5-second rule on a LAN with no new connection infrastructure. Polling is more robust than a long-lived connection across phones that sleep and wake.

**Alternatives considered**: Server-Sent Events or WebSocket (more moving parts, reconnect logic, and proxy considerations); refresh-only (rejected by the clarified requirement); cache the branding payload in the service worker (rejected: stale branding and an extra invalidation path).

## 8. Contrast and dark accent derivation

**Decision**: The backend computes WCAG relative luminance and contrast. The chosen accent must meet 4.5:1 for normal text against the light surface and must produce a derived dark-mode accent (hue preserved, lightened or darkened) that meets 4.5:1 against the dark surface. It also returns a readable `accent_contrast` (near-white or near-black) for text on filled accent controls. Presets are chosen to pass both modes.

**Rationale**: The administrator chooses one color; the system keeps both appearances readable. Deriving the dark variant is less error-prone than asking for two colors and keeps the admin flow simple.

**Alternatives considered**: require two colors (more input, more validation); fail any accent that does not work in both modes (would reject common warm colors); rely on the frontend only (backend enforcement is required for consistency).

## 9. In-app sheets and dialogs

**Decision**: Add `@radix-ui/react-dialog` and style it responsively: bottom sheet on mobile (slide-up, safe-area padding, drag handle affordance) and centred dialog on desktop. A `DialogProvider` exposes `confirm(options)`, `prompt(options)`, and a toast API. All `window.confirm`, `window.prompt`, and `window.alert` call sites move to these helpers.

**Rationale**: Radix provides focus trapping, escape handling, ARIA roles, and scroll locking — the hard parts of an accessible sheet. One provider centralizes behaviour and makes the browser-dialog removal testable.

**Alternatives considered**: a hand-written focus trap (error-prone); `vaul` plus Radix (extra dependency for little gain); leaving native dialogs (rejected by FR-012).

## 10. Icons

**Decision**: Add `lucide-react` and import only the needed icons. The default logo is a simple warm house/CR mark rendered as committed PNGs.

**Rationale**: A consistent, tree-shaken icon set is faster than drawing every glyph inline and keeps the bottom bar and actions recognizable.

**Alternatives considered**: inline SVGs only (more code, inconsistent stroke weights); a large icon font (unnecessary payload).

## 11. Service worker caching

**Decision**: Precache only the shell (HTML, JS, CSS, fonts, static images). Use network-only for `/api/*`, `/f/*`, `/healthz`, `/readyz`, and the manifest. Exclude these paths from the SPA navigation fallback. Cache the shell with `cleanupOutdatedCaches`.

**Rationale**: The clarified rule forbids customer data on the device. Appearance and API responses must always be live. The shell can still open instantly and show the unreachable state when the server is down.

**Alternatives considered**: cache API GETs (would show stale customer data); no shell caching (slower and weaker install experience).

## 12. Dark appearance

**Decision**: Follow the device setting with `prefers-color-scheme` (Tailwind’s default `media` dark mode). Provide warm dark tokens via CSS variables; no manual in-app toggle.

**Rationale**: Matches the clarified choice and preserves the current system-following behaviour without adding a theme setting.

**Alternatives considered**: light-only (removes an existing capability); a manual toggle (new scope, extra state, and persistence).

## 13. Public branding read and security

**Decision**: `GET /api/branding`, the manifest, and the icon/logo endpoints are public (no session) because the sign-in screen must show the branding. They expose only the accent, derived colors, version, update time, and image bytes. Writes and reset use `require_admin`; standard users receive 403 from the backend, not just hidden UI.

**Rationale**: The sign-in page needs branding before authentication, and appearance is not sensitive. Authorization stays on writes, matching the constitution’s backend-enforcement principle.

**Alternatives considered**: authenticate the read (would leave the sign-in screen unbranded); move branding to a static build step (would not be admin-editable).

## 14. Default branding assets

**Decision**: Commit default PNG icons (180, 192, 512, maskable 512) and a default logo PNG in the backend image. When the `branding` row has no custom logo, the API serves these defaults; `version` still versions the URLs.

**Rationale**: Installability and a branded sign-in must work before any administrator uploads a logo. Committed PNGs avoid runtime image generation.

**Alternatives considered**: generate defaults at runtime (unnecessary); use SVG-only defaults (iOS home-screen icons need PNG).

## 15. Validation and quality approach

**Decision**: Backend unit/API tests for color format, contrast, PNG dimensions, admin authorization, ETag/304, reset, and icon serving; frontend tests for navigation, sheets, polling, and the branding form; the existing acceptance suite for regressions; manual iPhone/Android install and re-add checks, dark mode, 320 px width, keyboard, and screen-reader checks.

**Rationale**: The risky parts are authorization, contrast, live propagation, and the installed icon; those get automated tests plus a real-device check. Pure visual styling is verified on the devices.

**Alternatives considered**: only manual QA (too easy to regress authorization); only unit tests (cannot prove install behaviour).
