# Quickstart & Validation: Classic Warm UI, Installable PWA & Custom Branding

**Feature**: `006-ui-pwa-branding` | **Date**: 2026-11-25

A run-and-verify guide. Contracts and field rules live in `contracts/` and `data-model.md`; this file proves the feature end to end.

## Prerequisites

- The stack is running on the office LAN over HTTPS with the root CA trusted on the test devices.
- An administrator account and at least one standard user.
- An iPhone (Safari) and an Android phone (Chrome) on the same network.
- Node 20+ and the backend Python 3.12 environment for local checks.

## Build and test

```bash
# backend
cd backend
python -m pytest -q
ruff check .

# frontend
cd ../frontend
npm ci
npm run lint
npm run test
npm run build

# rebuild the running stack (data and database untouched)
cd ..
docker compose up -d --build backend frontend
```

For the local demo stack, the project name is `records-live` and the site is `https://records.office.lan/`.

## 1. Design and navigation

1. On a phone at 320–430 px width, sign in. The app uses the Classic Warm palette, a fixed bottom bar (Customers, Scan, Excel Sync, Status, More), and content clear of the notch and home indicator.
2. Tap through every destination. Each page opens without horizontal scrolling; primary actions are at least 44×44 px.
3. On a desktop browser, confirm the same pages use the responsive navigation and remain usable at wide widths.
4. Switch the device to dark appearance. The warm dark variant is used and text, controls, and status colors remain readable.
5. Sign in as a standard user: Users and Branding are absent from More; direct URLs are refused.

**Expected**: the phone feels like a native app, the desktop remains complete, and permissions are unchanged.

## 2. Sheets instead of browser dialogs

1. Delete a customer, delete an attachment, and reset a password.
2. Each action opens an in-app sheet: bottom sheet on the phone, centred dialog on desktop. Cancel changes nothing; confirm performs the action.
3. The password reset uses an input sheet, not a browser prompt. Success uses a toast, not an alert.
4. Operate each sheet with the keyboard only (Tab, Enter, Escape) and with a screen reader. Focus enters the sheet, the title is announced, Escape cancels, and focus returns to the trigger.

**Expected**: no browser-native confirm, prompt, or alert appears in any flow.

## 3. Branding (administrator)

1. Open More → Branding.
2. Choose an accent preset and save. The preview updates immediately.
3. Enter a custom six-digit color value; save. If it fails contrast, a clear message appears and the previous branding remains.
4. Upload a logo as PNG, then as JPEG, then as SVG. Each is rasterized; the preview and generated icons appear.
5. Save. The sign-in screen, the app header, and the other session’s already-open page show the new accent and logo within 5 seconds without a refresh.
6. Try invalid inputs: a malformed color, a low-contrast color, a logo over the limit, and a partial icon set. Each is rejected with a message; the previous branding is unchanged.
7. Reset to default. The default accent and mark return within 5 seconds.
8. Restart the backend container. The saved branding persists after reload.

**Expected**: a single central appearance, readable in light and dark, with immediate in-session updates and no way for a standard user to change it.

## 4. Installable app and home-screen icon

1. On the iPhone, open `https://records.office.lan/` in Safari → Share → **Add to Home Screen**. Launch from the home screen: it opens standalone, with the app name and the current logo icon.
2. On Android Chrome, install the app and launch it from the home screen: standalone, correct name and icon.
3. As the administrator, change the logo and save. The in-app logo updates within seconds. Remove the installed app and re-add it: the new home-screen icon shows the saved logo.
4. Open the installed app with the server stopped. A clear unreachable state appears; no customer records are shown.
5. Restart the server, reopen the app, and sign in. The existing session rules (expiry, forced password change) still apply.

**Expected**: install succeeds on both platforms, the home-screen icon reflects the current logo after a re-add, and customer data is never cached on the device.

## 5. Accessibility and device checks

- Contrast: all text, controls, focus rings, and status badges meet WCAG 2.1 AA in both appearances after any accepted accent.
- Targets: primary mobile actions are at least 44×44 px.
- Zoom: form inputs use at least 16 px text; page zoom is not disabled.
- Motion: with reduced motion enabled, sheet and page transitions are minimal.
- Orientation: portrait and landscape do not clip content; safe areas are respected.

## 6. Regression checks

Run the existing automated suites and spot-check the critical flows:

- Sign-in, forced password change, lockout, and permission matrix.
- Customer search, natural order, create/edit/delete, duplicate rejection, normalization.
- Multi-file upload, 30 MB boundary, public link, scan to one PDF.
- Excel export/import, legacy ingestion, import report.
- Status page, backup status, and offline LAN operation.

**Expected**: zero critical or high regressions; the 8,000-customer search and listing targets are unchanged.

## Troubleshooting

| Symptom | Check |
|---|---|
| Install option missing | HTTPS trusted, manifest reachable at `/api/branding/manifest.webmanifest`, service worker registered |
| Old home-screen icon after a logo change | Remove and re-add the app; the icon is fixed at install time |
| Old shell after a deploy | Close and reopen the app; the service worker updates automatically |
| Branding not updating in an open session | `/api/branding` poll, ETag, tab focus; the change is within 5 seconds |
| Color rejected | Use a preset or a color that meets contrast against both light and dark surfaces |
| SVG upload rejected | Check the file is a valid image; the browser rasterizes it to PNG before upload |
| No camera / scan | Trusted HTTPS origin; camera permission allowed; the page is not a certificate warning |
| Customer data visible offline | This must not happen; verify `/api` is network-only in the service worker and report a defect |

## 7. SC review (2026-11-25)

| Criterion | Status | Evidence / remaining step |
|---|---|---|
| SC-001 responsive reachability | PENDING DEVICE | Every page is built and routed; confirm on the iPhone at 320–430 px (T024). |
| SC-002 customer/scan taps | PENDING DEVICE | Bottom nav and scan entry are built; confirm tap counts on the phone (T024). |
| SC-003 install on iOS/Android | PENDING DEVICE | Manifest, icons, `start_url`, and standalone are live; install on both phones (T030). |
| SC-004 live branding ≤5 s | PASS | `BrandingProvider` fake-timer test; live admin save incremented the version and updated the manifest. |
| SC-005 invalid color/logo | PASS | Backend 422 tests and client validation; previous branding retained. |
| SC-006 zero browser dialogs | PASS | `grep` finds none; confirm/prompt sheets and Escape/focus tests pass. |
| SC-007 WCAG AA contrast | PASS | Backend rejects low contrast; colour tests cover the default and presets; manual audit T051. |
| SC-008 44 px touch targets | PASS | Buttons use 44 px minimum; bottom navigation 56 px; manual audit T051. |
| SC-009 existing flows | PASS | Acceptance suite: 22 passed, 3 Windows-only backup tests skipped. |
| SC-010 2 s interactive | PENDING DEVICE | Production build is green; measure on the office LAN/phone (T049). |
| SC-011 dialog keyboard/screen reader | PARTIAL | Keyboard, Escape, and focus return are tested; screen-reader pass remains T045/T051. |
| SC-012 unreachable/no cached customer data | PENDING DEVICE | Service worker is NetworkOnly for `/api` and `/f`; confirm on an installed phone (T030). |
| SC-013 standard user refused branding | PASS | Backend integration test returns 403; no More entry. |
| SC-014 warm light/dark | PENDING VISUAL | Tokens and dark classes are in place; visual check on devices (T024/T051). |
| SC-015 home-screen icon after re-add | PENDING RE-ADD | Icon endpoints and versioning are live; remove/re-add on a phone after a logo change (T040). |

Remaining manual/device tasks: T024, T030, T040, T045, T049, T051.
