# Feature Specification: Admin Console — In-App Settings & Audit Log

**Feature Branch**: `008-admin-settings-audit`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Feature 008 — Admin console. Add centrally persisted in-app settings for the Arabic app name and short name, allowed attachment types (the existing 11 extensions only), and a maximum upload size from 1 to 30 MB with 30 MB remaining the hard ceiling. The settings apply to uploads, scanner PDFs and legacy ingestion; existing attachments above a newly lowered limit remain viewable but new ones are blocked. Add an append-only audit log for sign-in success/failure and all data-changing actions (customer, attachment, import, user, branding and settings), with actor snapshots, entity, minimal metadata, source and timestamp; never log passwords, notes or document contents. Add an Arabic Activity page with date/action/actor filters and pagination. Settings and Activity are admin-only. App-name changes update the manifest and in-app title and show the installed-app re-add warning. No read/public-view auditing and no purge/delete API in 008. Backup control is 009 and merge/data quality is 010."


## Clarifications

### Session 2026-11-26

- Q: Should rejected data-changing attempts, such as a duplicate customer or an invalid or oversized upload, appear in Activity? → A: Option A — record only successful data changes, plus sign-in and import failures; routine rejected customer/upload attempts are not audited.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Admin configures the app and file policy (Priority: P1)

An office administrator opens a new Arabic Settings screen under More, changes the app name and short name, chooses which existing attachment types staff may upload, and lowers the maximum upload size for the office network. Staff see the new name and the new rules without a redeploy.

**Why this priority**: The office currently needs an environment edit and a rebuild to change the app name or file policy. Central settings let the administrator adapt the system safely while keeping the 30 MB constitutional ceiling.

**Independent Test**: Sign in as an administrator, open Settings, change the app name, short name and maximum size, disable one file type, save, then verify the new name in the app/manifest and verify an upload above the new limit or of the disabled type is rejected while existing files still open.

**Acceptance Scenarios**:

1. **Given** a fresh installation, **When** the administrator opens Settings, **Then** the current Arabic app name and short name, all currently supported attachment extensions and the 30 MB maximum are shown.
2. **Given** the administrator changes the app name and short name, **When** they save, **Then** the Arabic name appears in the in-app title, logo area and installable-app manifest, and the screen warns that an already-installed app must be removed and re-added to refresh its installed name.
3. **Given** the administrator sets the maximum upload size to 5 MB, **When** a user uploads a 5 MB file, **Then** it is accepted; **When** they upload a file above 5 MB, **Then** it is rejected with an Arabic message naming the active limit.
4. **Given** the administrator disables the `.doc` extension, **When** a user tries to upload a `.doc` file, **Then** it is rejected with an Arabic message; **When** an existing `.doc` attachment is opened, **Then** it still opens and is not deleted.
5. **Given** the administrator enters a maximum below 1 MB or above 30 MB, **When** they save, **Then** the value is rejected, the previous setting is unchanged, and the error is Arabic.
6. **Given** a non-administrator, **When** they open More, **Then** Settings is not offered and a direct settings request is refused.

---

### User Story 2 - Admin reviews who changed what (Priority: P1)

An administrator opens an Arabic Activity screen to answer “who changed this customer, uploaded this document, imported this workbook or changed these settings, and when?” The log is append-only and shows the actor, action, target and time, but never passwords, notes or document contents.

**Why this priority**: Customer and document records can be changed by several accounts. The office needs accountability for deletions, imports, permission changes and settings changes without storing sensitive content in a second place.

**Independent Test**: Perform a sign-in failure, create/update/delete a customer, upload/delete an attachment, run an import, change a user and save a setting; then open Activity and confirm each action appears with the right actor and target, filters work, pagination works, and no sensitive values are present.

**Acceptance Scenarios**:

1. **Given** a failed sign-in, **When** the administrator opens Activity, **Then** the attempt is recorded with the attempted username, time, source and failure reason, but no password.
2. **Given** a customer is created, updated or deleted, **When** the administrator opens Activity, **Then** the actor, action, customer identifier and time are recorded; a customer delete also records the attachment count but never the note text.
3. **Given** an attachment is uploaded or deleted, **When** the administrator opens Activity, **Then** the actor, action, owning customer and file identifier are recorded, without storing the document contents.
4. **Given** an import starts, completes or fails, **When** the administrator opens Activity, **Then** the job identifier, filename, outcome and issue count are recorded.
5. **Given** a user, role, permission, password reset, branding or settings change, **When** the administrator opens Activity, **Then** the change is recorded with the actor and the changed field names; passwords are never recorded.
6. **Given** the administrator filters Activity by date range, action and actor, **When** they submit the filter, **Then** only matching events are shown and pages remain stable.
7. **Given** a non-administrator, **When** they request Activity, **Then** access is refused.
8. **Given** an audit entry exists, **When** any user tries to edit or delete it through the application, **Then** no such operation is offered or accepted.

---

### User Story 3 - Staff experience the configured policy consistently (Priority: P2)

A staff member sees the office's chosen app name and only the allowed file types, with the active size limit shown before choosing a file. Rejected files produce a clear Arabic reason, and documents that were already stored remain available.

**Why this priority**: A setting is only useful if every upload surface obeys it and if staff understand the rule before a failed attempt.

**Independent Test**: With a lowered limit and one disabled type, try an allowed upload, an oversized upload, a disabled type and an existing file from the list, upload form, scanner and legacy import; confirm the same policy applies everywhere and existing files still open.

**Acceptance Scenarios**:

1. **Given** the administrator has set a 5 MB limit and enabled only PDF and images, **When** staff open the upload picker, **Then** the picker offers only PDF and image types and shows 5 MB as the limit.
2. **Given** staff choose a 6 MB PDF, **When** they upload, **Then** the Arabic error names the 5 MB limit and no partial file is stored.
3. **Given** staff create a multi-page scan whose PDF exceeds 5 MB, **When** they save, **Then** the scan is rejected with the same Arabic limit message and no attachment is created.
4. **Given** a legacy import references a 6 MB file or a disabled type, **When** the import runs, **Then** that file is recorded as an issue and the valid rows/files continue.
5. **Given** an existing 20 MB attachment was stored before the limit was lowered to 5 MB, **When** staff open it, **Then** it opens normally and is not deleted or hidden.

---

### Edge Cases

- The app name is blank, only spaces, or longer than the agreed maximum; the save is rejected and the previous name remains.
- The short name is blank or too long for an installed-app label; the save is rejected with an Arabic message.
- The administrator tries to disable every attachment type; the save is rejected because at least one type must remain enabled.
- The maximum is exactly 1 MB, exactly 30 MB, 30 MB + 1 byte, 0 or 31 MB; only 1–30 MB inclusive is accepted.
- An existing attachment is larger than the newly selected limit; it remains viewable and is not removed.
- An attachment type is disabled while files of that type already exist; existing files remain viewable.
- Two administrators save settings concurrently; the latest successful save wins, and both changes appear in Activity.
- An audit write fails while a data change is being saved; the data change is not accepted without its audit entry.
- A sign-in failure has no matching account; the attempted username is recorded without revealing whether the account exists.
- A request has no usable source address or user agent; the event is still recorded with empty source fields.
- The import workbook limit (50 MB / 50,000 rows) is separate from the attachment limit and remains unchanged.
- A customer is deleted with attachments; the activity entry records a count, not the document contents or note text.
- A duplicate customer or an invalid or oversized upload is rejected and does not create an audit entry; sign-in failures and import failures still do.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST persist one central application-settings record that survives restarts and rebuilds.
- **FR-002**: System MUST provide an editable Arabic app name and short name, defaulting to «سجل العملاء» and its current short form.
- **FR-003**: System MUST apply the saved app name to the in-app title/logo area and the installable-app manifest.
- **FR-004**: System MUST show an Arabic warning that an installed app must be removed and re-added after an app-name change.
- **FR-005**: System MUST let an administrator enable or disable only the currently supported attachment extensions; it MUST NOT accept arbitrary new MIME types.
- **FR-006**: System MUST require at least one enabled attachment type.
- **FR-007**: System MUST let an administrator set a maximum upload size from 1 MB to 30 MB inclusive; 30 MB remains the hard ceiling and larger values MUST be rejected.
- **FR-008**: System MUST enforce the active maximum and enabled-type policy for direct uploads, scanner-generated PDFs and legacy file ingestion.
- **FR-009**: System MUST reject a disabled type or oversized file with a clear Arabic message that names the active rule; it MUST NOT store a partial file.
- **FR-010**: System MUST keep existing attachments viewable even when their type is disabled or their size exceeds a newly lowered limit, and MUST NOT delete them automatically.
- **FR-011**: System MUST expose the app name, short name and active file policy to signed-in clients so upload surfaces show the same rule before submission.
- **FR-012**: System MUST restrict application settings to administrators; the setting action MUST also be protected by an explicit permission.
- **FR-013**: System MUST keep an append-only audit record that the application cannot edit or delete.
- **FR-014**: System MUST record sign-in success and failure with the actor when known, the attempted username, outcome, time and source; it MUST NOT record passwords.
- **FR-015**: System MUST record successful data-changing actions for customers, attachments, imports, users, branding and settings. Rejected customer and upload validation attempts MUST NOT be recorded; sign-in and import failures are recorded as specified in FR-014 and FR-019.
- **FR-016**: System MUST record for each audited action: actor identity snapshot, action, entity type and identifier, timestamp, source address and user agent where available, and minimal metadata.
- **FR-017**: System MUST NOT record customer notes, document contents, passwords, session secrets or other sensitive values in the audit record.
- **FR-018**: System MUST record a customer deletion with the attachment count but without note or document content.
- **FR-019**: System MUST record import events at job level (start, completion, failure) with filename, outcome and issue count, not each individual row.
- **FR-020**: System MUST reject a data-changing action if its required audit entry cannot be written.
- **FR-021**: System MUST provide an Arabic Activity screen for administrators with date-range, action and actor filters and pagination.
- **FR-022**: System MUST restrict Activity to administrators; the audit view MUST also be protected by an explicit permission.
- **FR-023**: System MUST NOT audit customer reads, searches, attachment opens or public-link views in this feature.
- **FR-024**: System MUST keep audit entries indefinitely in this feature; no purge, delete or edit operation is provided.
- **FR-025**: System MUST keep the existing Arabic/RTL behaviour, 30 MB constitutional ceiling, house-number identity, permissions, attachments, scanning, public links, import row limits and backup scripts unchanged except where this feature explicitly changes the file policy.

### Key Entities

- **Application Settings**: The office-wide configuration; holds the Arabic app name, short name, enabled attachment types, maximum upload size, version and who/when last changed it.
- **Audit Event**: An immutable record of one sign-in or data-changing action; holds the actor snapshot, action, entity, minimal metadata, source and timestamp.
- **User, Customer, Attachment, Import Job, Branding**: Existing records whose changes are now audited.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of administrators can change the app name and see it in the in-app title and manifest within 5 seconds of saving, without a redeploy.
- **SC-002**: 100% of boundary checks pass: 1 MB accepted, 30 MB accepted, 30 MB + 1 byte rejected, a disabled type rejected, and every upload surface gives the same Arabic reason.
- **SC-003**: 100% of existing attachments above a newly lowered limit remain openable after the change.
- **SC-004**: 100% of the listed audited actions in FR-014/FR-015 produce an Activity entry in automated tests.
- **SC-005**: 0 passwords, notes, document contents or session secrets appear in a 100% sample of audit entries.
- **SC-006**: Activity filters return only matching events, and a page of up to 50 entries loads in under 2 seconds at 10,000 stored events.
- **SC-007**: 100% of non-administrator attempts to read settings or Activity are refused by the backend, not only hidden in the UI.
- **SC-008**: 100% of new settings and Activity screens are Arabic and RTL, with no English interface text.
- **SC-009**: 100% of disabled-type and oversized legacy files are recorded as import issues while valid rows/files continue.
- **SC-010**: A settings save whose audit entry fails is rejected with no partial setting change.
- **SC-011**: Browser acceptance covers changing the name, lowering the limit, rejecting an oversized upload and seeing the change in Activity.
- **SC-012**: The existing Arabic registry, live search, Excel, scanner, attachments, public links, permissions and PWA tests continue to pass.

## Assumptions

- The existing 11 attachment extensions are the complete allowed set; the administrator can only toggle them, not add new ones.
- For validation, 1 MB means 1,048,576 bytes and 30 MB means 31,457,280 bytes; the maximum must be a whole number of MB in the 1–30 range.
- The Arabic app name may be up to 60 characters and the short name up to 15 characters; blank or whitespace-only names are invalid.
- The 30 MB per-file ceiling is constitutional and unchanged; the administrator can only choose a value at or below it.
- The attachment limit applies to uploads, scanner PDFs and legacy ingestion; the separate 50 MB / 50,000-row workbook-import limit is unchanged.
- Settings and Activity are administrator-only; the underlying permissions exist for the permission model but are not granted to standard users in this feature.
- Audit entries are retained indefinitely in 008; retention, export and purge are later work.
- Sign-in audit writes are best effort and do not block authentication; a data-changing action is rejected if its required audit entry cannot be written.
- Rejected customer and upload validation attempts are not audited; only the failures explicitly listed in FR-014 and FR-019 are recorded.
- Sign-in success/failure are audited; sign-out, customer reads, searches, attachment opens and public-link views are not.
- Audit timestamps are stored in a single reference time and displayed in the office's local time in Arabic.
- When the app name changes, an already-installed app may keep its old installed name until it is removed and re-added; the Settings screen documents this.
- The latest successful concurrent settings save wins, and both saves appear in Activity.
- A customer delete records the attachment count; individual attachment deletes are recorded when deleted directly.
- Existing attachments are never removed by a settings change, even if their type is disabled or their size exceeds the new limit.
- Backup scheduling/control is feature 009 and duplicate/attachment merge is feature 010; neither is part of this specification.
- The installer and runbook documentation may remain English; the Settings and Activity screens are Arabic.
- The office has a stable LAN and the existing local HTTPS setup; no internet access is required.
