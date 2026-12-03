# Contract: PWA Manifest, Icons & Service Worker

**Feature**: `006-ui-pwa-branding` | **Date**: 2026-11-25

## Manifest endpoint

`GET /api/branding/manifest.webmanifest` — generated per request from the current branding.

`Content-Type: application/manifest+json`; `Cache-Control: no-store`.

```json
{
  "id": "/",
  "name": "Customer Records",
  "short_name": "Records",
  "description": "Customer records and document attachments for the office",
  "start_url": "/customers",
  "scope": "/",
  "display": "standalone",
  "display_override": ["standalone", "minimal-ui"],
  "orientation": "any",
  "background_color": "#F7F1E6",
  "theme_color": "#A84A26",
  "icons": [
    {
      "src": "/api/branding/icon-192.png?v=3",
      "sizes": "192x192",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/api/branding/icon-512.png?v=3",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "any"
    },
    {
      "src": "/api/branding/icon-maskable-512.png?v=3",
      "sizes": "512x512",
      "type": "image/png",
      "purpose": "maskable"
    }
  ]
}
```

**Rules**

- `theme_color` is the current accent; `background_color` is the warm cream.
- Every icon URL carries `?v=<version>` so a logo change produces new URLs.
- `start_url` is the customer list; unauthenticated launches redirect to sign-in.
- The manifest is appearance-only and contains no user or customer data.

## HTML head contract

`frontend/index.html` contains:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="theme-color" content="#F7F1E6" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Customer Records" />
<meta name="apple-mobile-web-app-status-bar-style" content="default" />
<link rel="manifest" href="/api/branding/manifest.webmanifest" />
<link rel="apple-touch-icon" href="/api/branding/apple-touch-icon.png" />
```

- The viewport allows safe-area insets; page zoom is not disabled.
- The Apple touch icon resolves to the current logo at add time.
- A static favicon fallback is included for a cold first load.

## Service worker contract

Built with `vite-plugin-pwa` (`generateSW`, `registerType: 'autoUpdate'`).

- Precache the shell: HTML, JS, CSS, fonts, and static images.
- **Network-only** for `/api/*`, `/f/*`, `/healthz`, `/readyz`, and the manifest.
- SPA navigation fallback to `/index.html`, excluding those paths.
- `cleanupOutdatedCaches: true`; the newest shell replaces the old one on the next open.
- Never cache customer data, API responses, branding metadata, or icons under `/api`.
- With the server unreachable, the shell opens and shows the clear unreachable state; it does not render cached customer records.

## Install and reinstall behavior

- **Install**: iOS Safari → Share → Add to Home Screen; Android Chrome → Install app / Add to Home screen. The installed app opens standalone with the current name and logo icon.
- **Logo change**: the in-app logo updates within seconds; the home-screen icon updates only after the user removes and re-adds the app (or reinstalls). The Branding settings page and the More area must show this instruction.
- **New release**: reopen the app; the service worker updates the shell without a reinstall.
- **Icon caching**: versioned icon URLs are immutable; the Apple touch icon is no-cache so a re-add fetches the current logo.

## Installability checklist

- LAN HTTPS with a trusted local CA on the device.
- Served manifest with `name`/`short_name`, `start_url`, `display: standalone`, `theme_color`, and 192 + 512 icons (including maskable).
- A registered service worker with a fetch handler.
- The app opens standalone with no browser chrome.
- No internet is required after installation; the app talks to the LAN server.
