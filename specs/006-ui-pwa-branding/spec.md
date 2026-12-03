# Feature Specification: Classic Warm UI, Installable PWA & Custom Branding

**Feature Branch**: `006-ui-pwa-branding`

**Created**: 2026-11-25

**Status**: Draft

**Input**: User description: "UI, PWA & Branding Requirements — FR-UI-01: All pages (Customers, Scanner, Excel Sync, Users, System Status) must share a cohesive Classic Warm design system, adapting cleanly between mobile bottom-tab navigation and responsive desktop layouts. FR-UI-02: Installable PWA — users on iOS Safari and Android Chrome can install the app via Add to Home Screen with proper app icons and standalone display mode. FR-UI-03: Custom Theme & Logo — a Branding/Appearance settings panel allowing the Admin to pick/hex-input a primary accent color and upload a custom logo (PNG/SVG/JPG), persisted centrally and applied dynamically across all sessions. FR-UI-04: In-App Sheet Dialogs — replace all browser confirmation/prompt alerts with accessible in-app confirmation sheets (bottom sheets on mobile, centered dialogs on desktop). Decisions: both mobile and desktop are first-class; full installable PWA; keep responsive desktop; admin can change color and logo; Classic Warm on all pages; in-app sheets replace browser dialogs."

## Clarifications

### Session 2026-11-25

- Q: When the app is installed on a phone, should it still show customer records while the office server is unreachable, or should it only open the installed shell and clearly report that the server is offline? → A: Option A — installable shell only; no customer data is cached; the app shows a clear unreachable state.
- Q: Which items should the phone's bottom navigation show directly, with everything else under a More entry? → A: Option A — Customers, Scan, Excel Sync, Status, More; Users and Branding live under More and are hidden for standard users; Change password and Sign out also live under More.
- Q: When an administrator saves a new accent color or logo, should screens that are already open update immediately, or should they pick up the change on the next page load or refresh? → A: Option B — already-open screens update within a few seconds without user action.
- Q: Should the Classic Warm design include a dark appearance, or should the app be light-only? → A: Option A — keep light plus a warm dark variant that follows the device/system setting.
- Q: Should a custom logo also replace the icon on the phone's home screen, or is it enough that the logo appears inside the app while the installed icon stays the packaged app icon? → A: Option C — the uploaded logo must become the home-screen icon; a reinstall or re-add is required after a logo change.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Phone-first daily use with a Classic Warm layout (Priority: P1)

An office staff member signs in on a phone, lands on a warm, calm screen, searches for a customer, opens the record, scans a document, and moves between the main areas using a fixed bottom navigation. A desktop user gets the same screens in a responsive layout without a separate app.

**Why this priority**: Most daily use happens on phones; the current desktop-first layout is the largest usability gap and the base on which the installable app and branding depend.

**Independent Test**: On a phone, sign in, find a customer, open the detail view, start a scan, and return to the list using only the mobile navigation. Repeat on a desktop browser and confirm every page is reachable and usable.

**Acceptance Scenarios**:

1. **Given** a signed-in staff member on a phone, **When** they sign in, **Then** they see a Classic Warm screen with fixed mobile navigation for Customers, Scan, Excel Sync, Status, and More; administrators also see Users and Branding under More, and standard users see only their permitted areas.
2. **Given** the same user on a desktop, **When** they sign in, **Then** every page is reachable from a responsive desktop navigation and content remains usable at wide widths.
3. **Given** any core page at 320–430 px width, **When** it is displayed, **Then** core content does not require horizontal scrolling and primary actions have touch targets of at least 44×44 px.
4. **Given** a phone with a notch or home indicator, **When** the app is open, **Then** content and navigation stay clear of the device safe areas.
5. **Given** a user who is new to the app, **When** they are signed in, **Then** they can reach the customer list in at most two taps and start a scan in at most three taps, after choosing or confirming the customer the scan belongs to.
6. **Given** a device set to dark appearance, **When** the app opens, **Then** it uses the warm dark variant and all text, controls, and status colours remain readable.

---

### User Story 2 - Installable app on iPhone and Android (Priority: P2)

A user adds the system to their home screen from Safari or Chrome, then opens it like an app: its own icon, its own name, full screen, no browser address bar.

**Why this priority**: Staff use the phone every day; an installed app removes the friction of finding a browser tab and makes the system feel like the office tool it is.

**Independent Test**: Install on an iPhone from Safari and on an Android phone from Chrome; launch each from the home screen, confirm the icon, name, and standalone display, then complete sign-in.

**Acceptance Scenarios**:

1. **Given** an iPhone on the office network, **When** the user chooses Add to Home Screen in Safari, **Then** the app appears with a recognizable name and icon and opens without browser chrome.
2. **Given** an Android phone in Chrome, **When** the user installs the app, **Then** it launches in standalone mode from the home screen.
3. **Given** an installed app and an unreachable server, **When** the app is opened, **Then** a clear unreachable state is shown and no stale customer data is displayed.
4. **Given** an installed app with an expired session, **When** it is opened, **Then** the user is returned to sign-in and cannot continue with the expired session.
5. **Given** a later release of the interface, **When** the installed app is reopened, **Then** the latest interface is loaded without reinstalling.
6. **Given** the current branding, **When** a user installs or re-adds the app to the home screen, **Then** the home-screen icon shows the current logo.

---

### User Story 3 - Admin customizes the accent color and logo (Priority: P2)

An administrator opens Branding/Appearance settings, chooses a warm accent color and uploads the office logo, previews the result, and saves it. Every user sees the same branding within seconds, including already-open sessions; the administrator can reset to the default at any time.

**Why this priority**: The office wants the system to look like its own tool, and a single central setting keeps every phone and desktop consistent.

**Independent Test**: As an administrator, change the accent and logo; verify the sign-in screen, an already-open session, and the app header on a second device update within seconds; restart the server and confirm the branding persists; reset to default and confirm the default returns everywhere.

**Acceptance Scenarios**:

1. **Given** an administrator, **When** they open Branding/Appearance settings, **Then** they can choose a preset or enter a color value, upload a logo, preview, save, and reset to default.
2. **Given** saved branding, **When** the administrator saves, **Then** every session — including already-open pages — shows the accent and logo within 5 seconds without user action, on sign-in and all app screens.
3. **Given** a standard user, **When** they try to open Branding/Appearance settings directly, **Then** access is denied in the interface and by the system, not only hidden.
4. **Given** an invalid color, a low-contrast color, or an unsupported or oversized logo, **When** the administrator saves, **Then** a clear message explains the problem and the previous branding remains unchanged.
5. **Given** a server restart or upgrade, **When** users refresh, **Then** the saved branding is still applied.
6. **Given** the administrator saves a new logo, **When** a user removes and re-adds the app to the home screen, **Then** the new home-screen icon shows the saved logo.

---

### User Story 4 - In-app sheets replace browser dialogs (Priority: P3)

When a user deletes a customer, removes a document, resets a password, or performs another consequential action, the app asks for confirmation in its own accessible sheet instead of a browser pop-up.

**Why this priority**: Browser dialogs break the app feel, cannot be styled or branded, and are inconsistent between iOS and Android.

**Independent Test**: Trigger every confirmation and prompt flow on a phone and a desktop; confirm no browser-native dialog appears, that cancelling changes nothing, and that confirming performs the action.

**Acceptance Scenarios**:

1. **Given** a consequential action, **When** the user triggers it, **Then** an in-app sheet shows the action, the affected item, a clear confirm, and a cancel.
2. **Given** a phone, **When** a sheet opens, **Then** it rises from the bottom and is reachable one-handed; on a desktop it is a centered dialog.
3. **Given** a password reset, **When** the administrator chooses it, **Then** the sheet collects and validates the new password instead of using a browser prompt.
4. **Given** a keyboard or screen reader, **When** a sheet opens, **Then** focus moves into it, its title is announced, Escape cancels, and focus returns to the trigger afterwards.
5. **Given** any acceptance flow, **When** it completes, **Then** no browser-native confirm, prompt, or alert has appeared.

### Edge Cases

- An administrator enters an invalid color value, a color that makes text unreadable, or a logo that is the wrong type, too large, or unsafe to display; the previous branding must remain and the reason must be clear.
- The logo is transparent, very light, very dark, or not square; it must remain legible and must never leave a broken image.
- An administrator resets to default or removes the logo while users are signed in; already-open sessions must return to the default within 5 seconds without action, or on the next refresh if live delivery fails.
- The logo is changed after the app was installed; the in-app logo updates within seconds, but the home-screen icon updates only after the user removes and re-adds the app (or reinstalls), and the interface must explain this step.
- The server is unreachable; the installed app must show a clear unreachable state and must not fall back to cached customer records.
- Two administrators change branding at almost the same time; the last saved change wins and other sessions see it within 5 seconds without action, without forced sign-out or data loss.
- The live update channel is unavailable; the app must remain usable, keep the last applied branding, and pick up the saved branding on the next page load or refresh.
- A standard user opens the branding settings by URL or by calling the system directly; access must be refused.
- The interface is used on a 320 px phone, in landscape, with a notch, with large system text, and with reduced motion enabled.
- Long customer names, notes, and house numbers must not break the layout; empty states and loading states must remain clear.
- The device is set to dark appearance; the warm dark variant must follow it, remain readable, and stay consistent with the light appearance.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: All listed pages — Customers, Customer Detail, Scanner, Excel Sync, Users (Accounts), System Status, Branding/Appearance, Sign-in, and Change Password — MUST share one cohesive Classic Warm visual language: warm neutral surfaces, deep warm text, a terracotta/amber-family default accent, classic heading treatment, soft corners, and restrained shadows. The light appearance is the default; when the device is set to dark, the app MUST use a warm dark variant that preserves the same hierarchy and contrast.
- **FR-002**: The interface MUST be responsive: mobile users navigate through a fixed bottom navigation, desktop users through a responsive navigation, and every page MUST be reachable on both without a separate build. The mobile bottom navigation MUST show Customers, Scan, Excel Sync, Status, and More; Users and Branding MUST sit under More and be visible only to administrators, and Change password and Sign out MUST also sit under More. Navigation MUST expose only the areas the signed-in user may access, and the mobile Scan entry MUST begin by choosing or confirming the customer the scan belongs to.
- **FR-003**: The redesign MUST preserve every existing capability and permission rule; no customer, attachment, import, user, permission, or backup behavior may be added, removed, or weakened.
- **FR-004**: The system MUST be installable from iOS Safari and Android Chrome via Add to Home Screen, with the correct app name, icons, and theme color, and MUST launch in standalone display without browser chrome.
- **FR-005**: An installed app MUST honour the existing session rules, including expiry and forced password change, and MUST return the user to sign-in when the session is no longer valid.
- **FR-006**: Branding/Appearance settings MUST be available only to administrators, enforced by the system for direct URL access and direct requests as well as hidden in the interface for standard users.
- **FR-007**: An administrator MUST be able to choose an accent color from presets or enter a color value, preview it, save it, and reset to the default.
- **FR-008**: An administrator MUST be able to upload, replace, and remove a logo in PNG, SVG, or JPEG form, with the accepted types and a maximum size stated to the user.
- **FR-009**: The chosen accent color and logo MUST persist centrally across restarts and upgrades and MUST apply to every sign-in and app screen for every user. Already-open sessions MUST receive the change within 5 seconds without user action; if the live update cannot be delivered, the next page load or refresh MUST apply it. The live update MUST carry appearance data only and MUST NOT expose customer data.
- **FR-010**: A chosen accent MUST preserve readable text, controls, focus indicators, and status colours; a color that fails the required contrast MUST be rejected or adjusted with a clear explanation.
- **FR-011**: The custom logo MUST appear on the sign-in screen, in the app shell, and as the app's home-screen icon, presented legibly on a square tile even when the source is not square or has transparency. After a logo change, the app MUST tell the administrator that each installed device must remove and re-add the app (or reinstall it) before the new home-screen icon appears; in-app, the logo updates within the live-update window.
- **FR-012**: Every browser-native confirmation, prompt, and alert MUST be replaced by an accessible in-app sheet or dialog: a bottom sheet on phones, a centred dialog on desktop, with a clear title, the affected item, confirm and cancel actions, and a visible destructive emphasis where relevant.
- **FR-013**: The interface MUST meet WCAG 2.1 AA for contrast, keyboard operation, visible focus, labelled controls, screen-reader announcement, and reduced-motion preferences; primary touch targets MUST be at least 44×44 px.
- **FR-014**: The interface MUST respect device safe areas, support 320 px and wider screens, portrait and landscape, and adapt between mobile and desktop layouts without clipped content.
- **FR-015**: The installed app MUST cache only the interface shell and MUST NOT store customer data on the device; when the system is unreachable it MUST show a clear unreachable state and MUST NOT present stale customer data, while existing local-network offline operation remains unchanged.
- **FR-016**: Uploaded logos MUST be handled safely: an uploaded SVG or image MUST NOT be able to execute scripts or embed unsafe content in the interface.
- **FR-017**: The default Classic Warm appearance MUST be available without any administrator action, and a reset MUST restore it completely.
- **FR-018**: Normal interface use and installation MUST NOT require internet access beyond the existing office network and its local secure connection.

### Key Entities *(include if data involved)*

- **Branding Profile**: The single appearance record for the installation. Holds the active accent color, the active logo (or the default mark), who last changed it, and when. Applies to every user and session; survives restarts.
- **User**: The existing account with an administrator role or a standard role. Administrators alone may view and change the Branding Profile.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the listed pages are reachable from mobile bottom navigation and from desktop navigation, and core pages require no horizontal scrolling at widths from 320 px to 430 px.
- **SC-002**: A signed-in user can reach the customer list in at most two taps and start a scan in at most three taps.
- **SC-003**: Installation succeeds in 100% of acceptance attempts on iOS Safari and Android Chrome, and the installed app launches in standalone mode with its name and the current logo as its icon.
- **SC-004**: 100% of already-open sessions show a saved accent and logo within 5 seconds without user action, and 100% still show them after a server restart or upgrade.
- **SC-005**: 100% of invalid color values, low-contrast colors, and unsupported or oversized logos are rejected with a clear message while the previous branding remains.
- **SC-006**: Zero browser-native confirm, prompt, or alert dialogs appear in any acceptance flow.
- **SC-007**: All text, controls, focus indicators, and status indicators meet WCAG 2.1 AA contrast after any accepted branding change, in both light and dark appearance.
- **SC-008**: 100% of primary mobile actions have touch targets of at least 44×44 px.
- **SC-009**: The existing acceptance flows — sign-in, customers, attachments, scanning, public links, Excel export/import, permissions, and backup status — continue to pass with zero critical or high regressions.
- **SC-010**: Core screens become interactive within 2 seconds on the office network.
- **SC-011**: 100% of in-app dialog flows are operable by keyboard alone and have an accessible name and role announced to a screen reader; focus returns to the triggering control afterwards.
- **SC-012**: When the system is unreachable, the installed app shows the unreachable state in 100% of attempts, has no customer data cached on the device, and never displays stale customer data.
- **SC-013**: 100% of attempts by a standard user to open or call the branding settings are refused by the system.
- **SC-014**: 100% of pages retain the warm visual language in both appearances; when the device is set to dark, the warm dark variant is used and all text, controls, and status colours remain readable without breaking.
- **SC-015**: 100% of installs or re-adds performed after a logo change show the new logo as the home-screen icon on iOS Safari and Android Chrome.

## Assumptions

- **Classic Warm direction**: warm cream/beige surfaces, deep brown or charcoal text, a terracotta/amber-family default accent, classic serif headings paired with a clean readable body face, soft rounded corners, and gentle shadows. Exact palette and type choices are a planning decision.
- **One office, one appearance**: a single installation serves one office; branding is global rather than per-user or per-device.
- **Admin-only branding**: the existing administrator role manages branding; no new permission is introduced.
- **Propagation**: already-open sessions receive a branding change within 5 seconds without user action; if live delivery fails, the next page load or refresh applies it. The live channel carries appearance data only, never customer data.
- **Installed icon**: the custom logo is also the home-screen icon. Phones take the icon at install time, so after a logo change each installed device must remove and re-add the app (or reinstall) to show the new icon; the interface must explain this to the administrator.
- **Dark appearance**: Classic Warm has a light default and a warm dark variant that follows the device/system setting; there is no separate in-app toggle.
- **Logo limits**: PNG, SVG, and JPEG are accepted; a sensible maximum size and recommended square dimensions are stated in the interface; unsafe SVG content is neutralised.
- **Accent values**: a standard color value (for example, a six-digit hex code) is accepted; presets are provided for the office.
- **PWA and network**: installation requires the existing local secure connection; normal use and installation do not require internet access. The installed app caches only the interface shell; customer records are never stored on the device (Clarifications, Session 2026-11-25).
- **No new language**: the interface remains in its current language; no translation work is included.
- **Supported browsers**: the existing set — Windows Chrome or Edge, Android Chrome, iOS Safari — remains the target.
- **No business change**: existing data, permissions, and workflows are unchanged; this feature changes presentation, installation, and branding only.
- **Out of scope**: per-user themes, multiple brands per installation, native app-store packages, dynamically changing the installed operating-system icon, offline access to customer data, and any new customer/attachment/import behavior.

## Dependencies

- The existing local secure (HTTPS) setup on the office network is required for installation and camera use.
- The existing administrator role and permission enforcement are reused for branding access.
- A live update channel is required to push branding changes to already-open sessions; it must carry appearance data only and must not expose customer data.
- The existing pages, routes, and acceptance flows remain the functional baseline to preserve.
