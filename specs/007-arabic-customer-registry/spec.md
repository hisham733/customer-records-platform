# Feature Specification: Arabic Customer Registry

**Feature Branch**: `007-arabic-customer-registry`

**Created**: 2026-11-25

**Status**: Draft

> **Amendment 2026-12-03:** the block is now **required** and part of the unique identity. The pair (block, house number) is unique; the same house may exist in different blocks. House numbers are digits/hyphens only. The statements below that describe block as optional/non-identifying or the house as globally unique are superseded by this amendment.

**Input**: User description: "Feature 007 — Arabic customer registry. Make the entire customer-records UI Arabic-only and right-to-left on phones and desktop, with no English in any user-facing screen, message, validation, empty/loading/error state, sign-in, customer list/detail/form, documents/scan, Excel, users, status, branding, or installable-app text. Customers use four fields: name, block, housing (the house number), and note. The house number remains the unique identity and keeps the existing normalization (for example 43 -- 6 → 43-6); block is a required attribute and part of the unique identity; the same house number is allowed in different blocks but rejected within the same block. Add the block field to the form, list, detail, search, Excel export/import, import issue report, reconciliation and customer data without losing existing data. Search updates live as the user types across name, block, housing and note, without submitting, with common Arabic letter variants and diacritics treated as equivalent, and returns first results within one second at 8,000 records. Move Status into More; primary navigation is Customers, Add, Scan, Excel, More; the app opens on Customers on phone and desktop. Excel export uses Arabic headers; import accepts Arabic headers and the existing English aliases; issue reports and reconciliation are Arabic. System user-facing errors and import issues are Arabic. The installable app uses an Arabic name, description and right-to-left direction; install/standalone and existing logo/icon behavior remain. Preserve all permissions, attachments, phone scanning, 30 MB exact limit, public links, offline behavior, backup status and security. Add Arabic/RTL acceptance tests and browser tests. Keep the app name a fixed Arabic default in this feature; the editable app name, audit log, backup settings, duplicate merge and attachment merge are separate features 008/009."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Arabic-first daily customer work (Priority: P1)

An office staff member signs in on a phone or a desktop and works entirely in Arabic, right-to-left. The customer list, search, record details, documents, phone scanning, Excel Sync, Users, Status and Branding screens all use Arabic labels and messages. The customer record shows four fields: name, block, housing (the house number), and note.

**Why this priority**: The office users are Arabic-speaking. An English interface is the largest remaining usability barrier, and the four-field customer shape is the primary daily data.

**Independent Test**: Sign in on a phone and a desktop, open every page, and confirm that all user-facing text is Arabic, the layout is right-to-left, the customer form/list/detail show name, block, housing and note, and the app opens on Customers with Status under More.

**Acceptance Scenarios**:

1. **Given** an office user opens the system on a phone or desktop, **When** the sign-in screen appears, **Then** every label, message and instruction is Arabic and the layout reads right-to-left.
2. **Given** a signed-in user opens the customer list, **When** they create or open a customer, **Then** the form and detail show name, block, housing and note in Arabic, with the house number normalized (for example `43 -- 6` becomes `43-6`).
3. **Given** the primary navigation, **When** the user looks at the bottom bar or desktop navigation, **Then** it offers Customers, Add, Scan, Excel and More, and Status is inside More.
4. **Given** the phone at 320–430 px or a desktop, **When** any page is displayed, **Then** content is not horizontally clipped, primary actions are at least 44×44 px, and the layout remains right-to-left.
5. **Given** the user opens documents, the scanner, Excel Sync, Users, Status or Branding, **When** the page is displayed, **Then** all user-facing text on that page is Arabic and no English interface text remains.

---

### User Story 2 - Live customer search (Priority: P1)

A staff member types part of a name, block, housing number or note and sees matching customers update immediately, without pressing a Search button.

**Why this priority**: Finding a customer is the most frequent phone task; submitting a form for every search is slow and feels unlike a phone app.

**Independent Test**: On the customer list, type in the search field and confirm results update while typing across all four fields, Arabic letter variants match, stale results do not appear, and the result appears within one second at 8,000 records.

**Acceptance Scenarios**:

1. **Given** the customer list, **When** the user types part of a name, **Then** matching customers update without the user pressing a search button.
2. **Given** the search field, **When** the user types a block, a housing number or part of a note, **Then** matching customers appear.
3. **Given** Arabic text, **When** the user types a common variant such as `احمد` for `أحمد` or omits diacritics, **Then** the same records match.
4. **Given** rapid typing, **When** an earlier request finishes after a later one, **Then** only the latest query's results are shown.
5. **Given** 8,000 customers, **When** a first-page search is performed, **Then** 95% of searches return in under one second and the empty state is shown in Arabic.

---

### User Story 3 - Arabic data exchange (Priority: P2)

An administrator exports customers to Excel with Arabic headers, imports an Arabic workbook (or the existing English-headed workbook), and reads the import issue report and reconciliation in Arabic. The block field is included without changing the unique house-number identity.

**Why this priority**: The office works from Excel and must migrate its existing data; a half-Arabic export or an English issue report would slow the migration.

**Independent Test**: Export the customer workbook, confirm Arabic headers and the four fields; import a workbook with Arabic headers and another with the existing English headers; confirm created/updated counts, block values, duplicate handling, and an Arabic issue report.

**Acceptance Scenarios**:

1. **Given** an export, **When** the workbook is opened, **Then** the customer sheet uses Arabic headers and includes name, block, housing and note.
2. **Given** a workbook with Arabic headers, **When** it is imported, **Then** valid rows create or update customers and the block values are stored.
3. **Given** an existing workbook with English headers, **When** it is imported, **Then** the same import succeeds using the existing aliases.
4. **Given** invalid, missing or duplicate rows, **When** the import finishes, **Then** valid rows are kept and the issue report lists the problems in Arabic.
5. **Given** the same house number in a different block, **When** it is imported, **Then** it is treated as a separate customer; the same block + house is a duplicate.
6. **Given** a reconciliation run, **When** the report is produced, **Then** the summary, customer rows and decisions are in Arabic and include the block field.

---

### User Story 4 - Arabic installable app (Priority: P2)

A staff member adds the system to the phone home screen and sees an Arabic app name and description; the app opens right-to-left in standalone mode, keeps the existing logo/icon behavior, and shows Arabic offline/unreachable messages.

**Why this priority**: The phone is the main device; an Arabic app name and direction are part of the product feeling, and the existing installability must not be lost.

**Independent Test**: Install on iOS Safari and Android Chrome, launch standalone, confirm the Arabic name, right-to-left layout and current icon; stop the server and confirm the Arabic unreachable state with no customer records cached.

**Acceptance Scenarios**:

1. **Given** a phone on the office network, **When** the user adds the app to the home screen, **Then** the app name and description are Arabic and it opens in standalone mode.
2. **Given** an installed app, **When** it opens, **Then** the layout is right-to-left and the current logo/icon is shown.
3. **Given** the server is unreachable, **When** the app is opened, **Then** the message is Arabic and no customer records are displayed.
4. **Given** an expired session or forced password change, **When** the installed app opens, **Then** the Arabic sign-in/change-password flow is shown.

### Edge Cases

- Every customer must have a block; a record without a block is rejected.
- The same house number in a different block is a separate customer; the same block + house is a duplicate.
- Two customers differ only by Arabic letter variants (for example `أحمد` and `احمد`) or diacritics; search must find both, and duplicate handling still follows the house number.
- A customer name or note is very long, contains Latin text, numbers or line breaks; the Arabic layout must not break and search must still find it.
- Live search is left empty, returns no matches, or returns while a newer query is pending; the state must be clear and only the latest result may be shown.
- A workbook has Arabic headers, English headers, both, missing columns, extra columns, or 8,000 rows; the import must report the problem in Arabic and keep valid rows.
- The app is already installed and the interface changes; the shell must update without requiring a reinstall, while any installed-name change may require a re-add.
- The scanner camera is denied, the PDF exceeds 30 MB, or the device is offline; messages must be Arabic and no document may be attached.
- A user lacks a permission; the refusal message must be Arabic and the action must remain refused.
- A phone is at 320 px width, in landscape, with a notch, or uses large system text; content must remain readable and reachable.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: All user-facing text MUST be Arabic, with no English interface text on any screen, message, validation, empty/loading/error state, sign-in, customer list/detail/form, documents/scan, Excel Sync, Users, Status, Branding or installable-app surface.
- **FR-002**: Every page MUST use a right-to-left layout with readable Arabic typography and Arabic date and number formatting on phone and desktop.
- **FR-003**: A customer MUST use exactly four primary fields: name (required), block (required), housing (required), and note (optional).
- **FR-004**: Housing MUST be the house number. The normalized house number is numeric-only (digits and hyphens), with leading zeros folded in numeric segments (`43 -- 6` → `43-6`, `43-06` → `43-6`). It is unique within a block.
- **FR-005**: A block MUST be required and part of identity: it MUST be displayed, searchable, exported and imported. The same house number in another block is a separate customer; the same block + house is a duplicate.
- **FR-006**: Search MUST update live while the user types, without a submit action, across name, block, housing and note. A short pause before the request is acceptable; stale results MUST NOT replace newer results.
- **FR-007**: Search MUST treat common Arabic letter variants as equivalent (for example `أ`, `إ`, `آ` with `ا`; `ى` with `ي`; `ة` with `ه`), ignore Arabic diacritics and tatweel, and continue to find Latin names and numbers.
- **FR-008**: Primary navigation MUST be Customers, Add, Scan, Excel and More. Status MUST live under More. The app and the sign-in destination MUST open on Customers, and the desktop navigation MUST offer the same destinations.
- **FR-009**: Excel export MUST use Arabic headers and include name, block, housing and note. Import MUST accept the Arabic headers and the existing English aliases, keep valid rows, and produce an Arabic issue report and Arabic reconciliation report that include the block field.
- **FR-010**: All validation, permission, duplicate, import-issue, offline and other user-facing messages MUST be Arabic.
- **FR-011**: The installable app MUST present an Arabic name and description and a right-to-left direction, open in standalone mode, and keep the current logo/home-screen icon behavior. The app name MUST default to the Arabic name «سجل العملاء» in this feature.
- **FR-012**: The feature MUST preserve every existing capability: permissions and system-enforced refusals, customer creation/editing/deletion, duplicate rejection, multi-attachment upload, phone scanning to one PDF, the exact 30 MB limit, public document links, Excel export/import and legacy ingestion, offline operation, status and backup status.
- **FR-013**: The interface MUST meet WCAG 2.1 AA for contrast, keyboard operation, visible focus, labelled controls, screen-reader announcement and reduced motion; primary mobile actions MUST be at least 44×44 px.
- **FR-014**: Existing and imported customer data MUST be preserved. Every record must have a block; the migration stops with a report if a record has no block. It MUST NOT lose names, notes, attachments, house numbers or links.
- **FR-015**: Automated acceptance MUST cover the Arabic interface, right-to-left layout, the four fields, live search, navigation, Excel Arabic/English headers, import issues, PWA name/direction and the unchanged 30 MB/permission behaviors; browser-level acceptance MUST cover the primary phone and desktop journeys.
- **FR-016**: The Admin Guide and Staff Guide MUST be Arabic for office users. The installer runbook and installation guide MAY remain English for the installer.

### Key Entities *(include if data involved)*

- **Customer**: The office record. Primary attributes: name, block (required), housing/house number (required, normalized), note. The pair (block, house number) is unique.
- **Block**: A required classification of the customer's location and part of the unique identity.
- **Branding and installed app**: The existing accent/logo and installable-app behavior; the app presents an Arabic name and direction without changing the existing permissions or security model.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of user-facing strings across all listed pages and states are Arabic, with no English interface text and a right-to-left layout on every page.
- **SC-002**: 100% of customer create/edit/detail/list journeys use only name, block, housing and note; block is required; the same block + house is rejected as a duplicate; the same house in a different block is accepted; normalization examples pass.
- **SC-003**: With 8,000 customers, 95% of first-page searches return in under one second, and live results update within one second of the user pausing typing.
- **SC-004**: Common Arabic letter variants and diacritics return the same records; Latin names and numbers remain searchable.
- **SC-005**: Excel export is Arabic-headed and includes all four fields; import succeeds with Arabic and existing English headers; the issue report and reconciliation are Arabic and preserve all valid rows.
- **SC-006**: Installation succeeds on iOS Safari and Android Chrome in 100% of acceptance attempts, showing the Arabic app name and direction and opening standalone with the current icon.
- **SC-007**: Existing critical flows — permissions, attachments, phone scanning, 30 MB boundary, public links, offline behavior and backup status — pass with zero critical or high regressions.
- **SC-008**: All text, controls, focus indicators and status indicators meet WCAG 2.1 AA contrast; primary mobile actions are at least 44×44 px; keyboard and screen-reader journeys work in Arabic.
- **SC-009**: Every page is usable at 320–430 px and on desktop, in portrait and landscape, with no horizontal clipping and with safe-area insets respected.
- **SC-010**: Existing records and imported data retain names, notes, attachments and links; every record has a block; 8,000 imported rows reconcile without unexplained differences.
- **SC-011**: The app opens on Customers; Status is reachable under More; the Add, Scan and Excel destinations work on phone and desktop.
- **SC-012**: Automated browser acceptance covers the primary Arabic phone and desktop journeys, live search, the four fields, navigation, Excel and installable-app behavior.

## Assumptions

- **Arabic-only interface**: Office users see Arabic only; no language switch is part of this feature. The spec document and installer documentation may remain English for the build team.
- **Housing and identity**: Housing means the existing house number. It is numeric-only and normalized. The pair (block, house) is the unique identity; blocks are required.
- **Four fields, no phone**: The customer form is name, block, housing, note. Phone is not part of this feature.
- **App name**: The app name is a fixed Arabic default («سجل العملاء») in this feature. Making it editable is feature 008.
- **Existing data**: Every record must have a block. The migration stops if a record has no block so the operator can fill it before upgrading.
- **Excel compatibility**: The office may have Arabic-headed or English-headed workbooks; both are accepted. The Arabic export is the new standard.
- **Unchanged limits**: The 30 MB per-file limit, the multi-attachment rules, the permission model, the LAN/offline behavior, the existing backup scripts and the security model are unchanged.
- **Unchanged scope**: In-app settings, audit log, backup scheduling, duplicate merge, attachment merge and an editable app name are features 008/009, not this specification.
- **Docs split**: Admin and Staff guides become Arabic; installation and runbook docs stay English for the installer.
- **Installed app**: The interface updates without reinstall; if the installed app name changes later, a re-add may be required. That behavior is documented but changing the app name is out of this feature.
- **Phones and desktop**: The target browsers remain iOS Safari, Android Chrome, and Windows Chrome/Edge; the reference deployment remains the LAN Windows server.

## Dependencies

- The existing customer, attachment, scanner, Excel, permission, status and installable-app behavior from Phases 1–6.
- Arabic data from the office for search, import and reconciliation.
- The existing local HTTPS setup, needed for installation and camera use.
- The phase‑5 acceptance and handover re-run after this feature and features 008/009.
