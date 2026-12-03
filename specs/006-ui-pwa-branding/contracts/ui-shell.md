# Contract: UI Shell, Navigation & Sheets

**Feature**: `006-ui-pwa-branding` | **Date**: 2026-11-25

## App shell

- **Mobile**: fixed top bar (current page title, back action where relevant, logo) + scrollable content + fixed bottom navigation. Content is inset for the notch and home indicator.
- **Desktop**: top navigation with the same destinations; overflow menu for admin items and account actions. Content is centred with a comfortable maximum width.
- **Bars**: bottom navigation ≈ 64 px plus safe-area padding; touch targets ≥ 44×44 px.
- **Body**: `100dvh` layout, no double scrollbars; the scanner and sheets lock background scrolling.

## Destinations

| Mobile bottom bar | Desktop top bar |
|---|---|
| Customers | Customers |
| Scan | Scan |
| Excel Sync | Excel Sync |
| Status | Status |
| More | More / account menu |

**More contains**: Users (admin), Branding (admin), Change password, Sign out, and the install/reinstall hint. Admin-only entries are filtered by role on the client and refused by the server. A standard user never sees Users or Branding.

**Scan entry**: starts by choosing or confirming the customer; the camera never opens without a customer.

## Page patterns

- **Customers**: sticky search with a clear button, phone cards (house number first, name, notes snippet, updated date), a floating **New customer** button, and **Load more** instead of page-size controls. Desktop keeps a table.
- **Customer detail**: hero header (name, house number, notes), document cards with Open / Copy link / Delete, and sticky **Scan** and **Upload** actions on phones.
- **Scanner**: full-screen camera, bottom shutter, page thumbnail strip, larger crop handles, sticky **Save as one PDF**; same 30 MB and one-PDF rules.
- **Excel Sync**: export/import cards, job cards with status chips, issue cards; desktop tables allowed.
- **Users**: account cards with role and permission chips; actions in a sheet. Desktop table allowed.
- **Status**: warm cards for parts, version, server time, free space, and the camera check.
- **Branding (admin)**: accent presets + color value, live preview, logo upload with generated icon preview, save, reset, contrast warnings, and the reinstall instruction.
- **Login / Change password**: centred warm card, large fields, show/hide password, clear error text.

## Sheets and dialogs

- **Mobile**: bottom sheet (slide-up, drag handle, safe-area padding).
- **Desktop**: centred dialog.
- **Content**: title, description, affected item, a clear confirm, and a cancel. Destructive confirms use the danger treatment.
- **Prompt**: an in-app input sheet for actions such as resetting a password; validation happens in the sheet.
- **Toast**: replaces `window.alert` for success messages.
- **Accessibility**: focus moves into the sheet, the title is announced, Escape cancels, focus returns to the trigger, background scroll is locked.
- **No browser dialogs**: zero `window.confirm`, `window.prompt`, or `window.alert` in any flow.

## Branding application

- CSS variables on the document root: accent, dark accent, accent contrast, surfaces, text, muted, borders, logo URL.
- The accent applies to primary buttons, active navigation, links, focus rings, and selected states; it never replaces semantic success/warning/danger colors.
- Light is the default; a warm dark variant follows `prefers-color-scheme`.
- The sign-in screen and app shell show the current logo. A logo change reaches already-open sessions within 5 seconds; the admin’s session updates immediately.
- The home-screen icon is the uploaded logo; after a logo change the admin and staff are told to remove and re-add the installed app.

## States

- **Loading**: skeletons for lists and cards; no layout jump.
- **Empty**: warm, short message and the primary action.
- **Error**: readable message, retry action, no raw stack traces.
- **Unreachable**: clear offline state; the installed shell does not show cached customer data.

## Accessibility and device rules

- WCAG 2.1 AA contrast in both appearances; 44×44 px minimum targets; visible focus.
- Inputs use at least 16 px text to prevent iOS zoom.
- Keyboard and screen reader operable; reduced-motion preference respected.
- Safe-area insets, 320 px and wider, portrait and landscape; no clipped content.
- No customer data cached by the installed app; `/api` is always live.
