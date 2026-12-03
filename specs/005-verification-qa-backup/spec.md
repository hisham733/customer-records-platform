# Feature Specification: Verification, QA, Backup & Handover

**Feature Branch**: `005-verification-qa-backup`

**Created**: 2026-11-24

**Status**: Draft

**Input**: User description: "phase 5" - Phase 5 (Verification, QA & Backup Setup) of
`customer_records_document_attachment_system_plan.md`.

## Clarifications

### Session 2026-11-24

- Q: Must the backup be proven over 30 real consecutive nights before sign-off, or can the retention rule be proven with generated sets while a shorter real run confirms reliability? → A: Simulated only; retention is proven with generated sets and no real overnight run is required.
- Q: Where must the backup copy be kept? → A: A separate attached drive plus a weekly removable copy kept off-site.
- Q: Which defect severities should block handover? → A: Critical and high block; medium and low may ship with a documented workaround and owner.
- Q: When the real dataset contains conflicting or duplicate house numbers, who decides how each is resolved? → A: The office decides each conflict; the builder reports the exception list and applies the decisions during the final import.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Prove the Live System Works Before Handover (Priority: P1)

The office operator and a staff member walk through every critical daily flow on the real server and the
real office network — signing in, finding and editing customers, attaching documents, scanning with a
phone, opening shared links, exporting and importing — and record a pass or fail for each with the
device used.

**Why this priority**: The system only replaces the manual workflow if each critical flow works on the
actual hardware, network, phones, and data. This is the gate for handover.

**Independent Test**: Run the acceptance procedure on the reference server and the agreed device set,
produce the evidence sheet, and confirm no critical flow fails.

**Acceptance Scenarios**:

1. **Given** the production-like stack on the reference server, **When** the operator runs the documented
   acceptance procedure, **Then** every critical flow has a recorded result with date, device, and a pass
   or fail.
2. **Given** a failure during the procedure, **When** it is recorded, **Then** it has a severity, an
   owner, and a resolution or an accepted workaround before sign-off.
3. **Given** the phone scan flow, **When** at least one Android phone and one iPhone run it on the secure
   office address, **Then** each produces one PDF attached to the chosen customer.
4. **Given** an exported workbook, **When** a document link is clicked from a spreadsheet program on the
   office network, **Then** the document opens without signing in.
5. **Given** a user with each permission profile, **When** the permission matrix is exercised,
   **Then** every allowed action succeeds and every denied action is refused with the missing permission
   named.
6. **Given** the final acceptance run, **When** it completes, **Then** no critical or high severity
   defect remains open.

---

### User Story 2 - Load and Reconcile the Real Customer Dataset (Priority: P1)

The operator imports the office's actual spreadsheet of about 8,000 customers and its legacy documents,
then compares the result with the source: record counts, house numbers, names, notes, additional
columns, and document links.

**Why this priority**: A technically working system with wrong or missing records is not usable; the real
dataset is the business content.

**Independent Test**: Import the real workbook, generate the reconciliation evidence, and confirm zero
unexplained differences before sign-off.

**Acceptance Scenarios**:

1. **Given** the real workbook, **When** it is imported, **Then** every valid row is created or updated
   and every invalid row is listed with its row number and reason.
2. **Given** the import result, **When** the reconciliation is run, **Then** the customer count, house
   numbers, names, notes, and additional columns match the source with only explained differences.
3. **Given** legacy file references, **When** the import finishes, **Then** every valid file is copied
   and has a working direct link, and every missing or invalid file is listed.
4. **Given** duplicate or conflicting house numbers in the source, **When** they are reviewed, **Then**
   the office records a decision for each and the decision is applied to the migrated data.
5. **Given** a second import of the same workbook, **When** it completes, **Then** no customer is lost and
   the report shows the resulting duplicates for a decision.
6. **Given** the final migration, **When** staff start using the system, **Then** no further import runs
   until the data freeze is lifted.

---

### User Story 3 - Protect the Data with Scheduled Backups and a Proven Restore (Priority: P1)

The operator confirms a nightly automatic backup runs, covers the database and documents, keeps 30 days,
and reports failures. They then restore a backup onto the server and confirm the records and sampled
documents come back.

**Why this priority**: A records system without a tested restore is not safe to put into production.

**Independent Test**: Let or trigger a scheduled backup, verify its contents and status, then perform the
documented restore drill and compare record counts and sampled document contents.

**Acceptance Scenarios**:

1. **Given** the nightly task is registered, **When** the operator triggers it as the scheduler
   would, **Then** the backup completes and records its result without manual data selection.
2. **Given** a completed backup, **When** it is inspected, **Then** it contains the database dump, the
   attachment files, the legacy staging files, and a manifest with scope and status.
3. **Given** 30 generated daily sets, **When** retention is checked, **Then** exactly the 30 newest
   successful sets remain and older sets are removed.
4. **Given** the backup destination is full or unavailable, **When** the backup runs, **Then** it fails
   visibly, records a failed manifest, and does not delete an older good set.
5. **Given** a selected good backup, **When** the operator runs the documented restore, **Then** the
   system returns within the target time with matching record counts and sampled documents identical.
6. **Given** users are working during a backup, **When** it completes, **Then** their work is not
   interrupted and the backup remains consistent.
7. **Given** the server loses power mid-backup, **When** it restarts, **Then** no partial set looks
   successful and the next scheduled run succeeds.
8. **Given** a weekly off-site rotation, **When** the latest copy is taken to the agreed off-site
   location, **Then** it is complete, readable, and recorded with its date and destination.

---

### User Story 4 - Hand Over with Documentation and Training (Priority: P2)

The office receives the runbook, device-trust guide, administrator guide, acceptance evidence, known
issues, and a short training session, and the responsible manager signs the handover.

**Why this priority**: The office must be able to run, back up, restore, and support the system without
the builder present.

**Independent Test**: A staff member who did not build the system follows the runbook to start, check,
back up, and restore it, and the manager signs the acceptance sheet.

**Acceptance Scenarios**:

1. **Given** the handover package, **When** the operator follows the runbook unaided, **Then** they can
   start, stop, check, back up, and restore the system.
2. **Given** the acceptance evidence, **When** the manager reviews it, **Then** each criterion is
   recorded as passed, failed with an accepted workaround, or out of scope with approval.
3. **Given** the training session, **When** it ends, **Then** at least one administrator and one staff
   user can perform their core tasks unaided.
4. **Given** the known-issues list, **When** it is reviewed, **Then** every open defect has a severity,
   impact, workaround, and owner.
5. **Given** the final sign-off, **When** it is signed, **Then** the handover date, participants,
   software version, and backup location are recorded.

---

### Edge Cases

- **Duplicate house numbers across the real data**: Reported to the office for a decision; the builder
  applies the decision and the existing record is never overwritten silently.
- **Legacy files missing from the source computer**: Listed with row and path; the customer record still
  imports.
- **Dataset larger than 8,000**: The import continues; reconciliation reflects the actual count.
- **Concurrent edits during migration**: Staff are notified of the data freeze; edits made after the
  import start are reported or re-applied before sign-off.
- **Backup and live data on the same disk**: Flagged as a risk; the backup location must be a separate
  physical device or share.
- **Backup destination full**: Failure recorded; no older good set removed.
- **Off-site copy missing or unreadable**: Flagged in the handover evidence; the last good local set is
  kept and the operator is told to repeat the rotation.
- **Restore during office hours**: The documented restore takes the system offline; users are warned.
- **Restore with a newer schema than the backup**: Refused with a clear message instead of a partial
  restore.
- **File exactly 30 MB**: Accepted; one byte more is refused.
- **Scan PDF over 30 MB**: Refused before upload with guidance.
- **iOS Safari camera quirks or device trust missing**: Documented first-visit steps; the scan test uses
  a supported browser version.
- **Power loss during import or backup**: Job or backup is marked failed; saved data remains.
- **Old frontend cached after upgrade**: A hard refresh or version check is in the runbook.
- **Clock drift while offline**: The status view shows server time; evidence records the time source.
- **Operator unavailable**: A second named person can perform backup and restore from the runbook.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The project MUST provide one documented, repeatable acceptance procedure covering sign-in,
  customers, search and sorting, attachments, scanning, public links, export, import, legacy ingestion,
  permissions, backup, restore, and offline operation.
- **FR-002**: Every acceptance step MUST record its result, date, device, software version, and the
  person who ran it.
- **FR-003**: The acceptance procedure MUST be run on the reference Windows server and on at least three
  client devices: a Windows desktop browser, an Android phone, and an iPhone.
- **FR-004**: The supported browser set MUST be Windows Chrome/Edge, Android Chrome, and iOS Safari on
  versions no older than two major releases behind current at handover.
- **FR-005**: Any failed step MUST be recorded with severity, impact, owner, and resolution or accepted
  workaround; no critical or high severity defect may remain open at sign-off. Critical means data loss,
  a security exposure, or the system being unusable; high means a core flow is blocked with no
  workaround; medium means a flow is degraded but usable; low is cosmetic.
- **FR-006**: Acceptance MUST confirm the house-number normalization and duplicate rejection examples
  from the constitution, including `43 -- 6` normalized to `43-6` and `44--6` normalized to `44-6`.
- **FR-007**: Acceptance MUST confirm the exact 30 MB boundary: 31,457,280 bytes accepted and one byte
  more refused, for both direct upload and the compiled scan PDF.
- **FR-008**: Acceptance MUST confirm a multi-page phone scan becomes one PDF, attaches to the selected
  customer, and opens from the record and from its direct link.
- **FR-009**: Acceptance MUST confirm exported workbook links open documents without sign-in from the
  office network and expose no other data.
- **FR-010**: Acceptance MUST exercise every role and permission combination in the agreed matrix and
  confirm allowed actions succeed and denied actions name the missing permission.
- **FR-011**: Acceptance MUST measure search, paging, customer detail, and attachment listing at the
  target scale and record the results against the performance criteria.
- **FR-012**: Acceptance MUST confirm normal operation with the internet link disconnected, including a
  restart while offline.
- **FR-013**: The real customer workbook (about 8,000 rows) MUST be imported through the product import
  path, not written directly to the database.
- **FR-014**: A reconciliation report MUST compare source and system on customer count, canonical and
  entered house numbers, names, notes, and additional columns, and MUST itemize every difference.
- **FR-015**: Every unexplained difference MUST be resolved or explicitly accepted by the office before
  sign-off; zero unexplained differences MUST remain.
- **FR-016**: Every valid legacy file reference MUST be copied, attached, and linked; every invalid,
  missing, or oversized reference MUST appear in the issue report.
- **FR-017**: Duplicate or conflicting house numbers found in the real data MUST be presented to the
  office as an exception list; the office MUST record a decision for each (merge, rename, or keep), and
  the builder MUST apply the recorded decision before the final migration.
- **FR-018**: A data-freeze window MUST be agreed and announced for the final import; edits made during
  the freeze MUST be captured and reconciled afterward.
- **FR-019**: The system MUST register a nightly automatic backup of the database, managed attachments,
  and legacy staging, with an on-demand backup available to the operator. Verification MUST confirm the
  schedule registration and that the scheduled command performs a complete backup when triggered.
- **FR-020**: Each backup MUST produce a manifest recording scope, start and finish time, counts, and
  success or failure, and MUST be written atomically so a partial set never looks successful.
- **FR-021**: Backups MUST be retained for the configured 30 days, and older successful sets MUST be
  pruned automatically without ever pruning a failed set.
- **FR-022**: Backup failures, including a full or missing destination, MUST be visible to the operator
  without reading raw logs and MUST NOT remove the last good backup.
- **FR-023**: The backup destination MUST be a separate attached drive, and a complete copy MUST be
  rotated weekly to an agreed off-site location. The runbook MUST state both requirements and how to
  verify each copy.
- **FR-024**: A documented restore procedure MUST return the system to a selected successful backup and
  MUST refuse a backup created by a newer incompatible version.
- **FR-025**: At least one full restore drill MUST be executed and recorded before sign-off, with
  customer counts compared and sampled documents verified by size and content.
- **FR-026**: The recovery targets MUST be met in the drill: no more than 24 hours of data at risk and
  restoration complete within 2 hours of starting.
- **FR-027**: The runbook MUST cover startup, shutdown, status, accounts and permissions, exports,
  imports and legacy paths, scanning, public links, backup, restore, upgrade, and common failures.
- **FR-028**: An administrator guide and a short staff guide MUST be provided for daily use.
- **FR-029**: A training session MUST be delivered to at least one administrator and two staff users.
- **FR-030**: A known-issues list with severity, impact, workaround, and owner MUST be delivered.
- **FR-031**: A handover record MUST capture date, participants, software version, server address,
  backup location, and signatures.
- **FR-032**: Verification and fixes MUST NOT introduce new business features.

### Key Entities *(include if feature involves data)*

- **Acceptance Evidence Sheet**: One row per acceptance step with criterion, device, date, operator,
  result, and notes.
- **Reconciliation Report**: Source-versus-system comparison for counts and fields, with an itemized
  difference list, the office's recorded decision for each conflict, and the applied resolution.
- **Backup Set**: A dated, restorable set containing the database dump, attachment files, legacy staging
  files, and a manifest.
- **Restore Drill Record**: The backup used, start and finish times, data counts compared, sampled
  documents checked, result, and operator.
- **Handover Package**: Runbook, device-trust guide, administrator and staff guides, evidence sheet,
  known issues, training record, and signed handover record.
- **Defect Record**: Severity, description, affected flow, owner, workaround, and resolution status.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the critical acceptance steps pass on the reference server and agreed devices, or
  have an accepted workaround signed by the office.
- **SC-002**: 0 critical and 0 high severity defects remain open at handover.
- **SC-003**: The 30 MB boundary behaves exactly in 100% of trials for uploads and scans.
- **SC-004**: Normalization examples and duplicate rejection pass in 100% of checks.
- **SC-005**: A three-page scan attaches as one PDF and opens correctly on at least one Android and one
  iPhone in 100% of runs.
- **SC-006**: 100% of sampled exported document links open without sign-in from the office network.
- **SC-007**: The real dataset reconciliation shows zero unexplained differences, with 100% of source
  house numbers represented and 100% of entered values preserved.
- **SC-008**: 100% of valid legacy file references are copied and linked, and 100% of invalid references
  are listed with a reason.
- **SC-009**: A generated run of 30 daily backup sets leaves exactly the newest 30 successful sets, the
  nightly scheduled task is registered, and triggering the scheduled command performs a complete
  backup with zero manual data selection.
- **SC-010**: 100% of simulated backup failures are visible to the operator and leave the last good set
  intact.
- **SC-011**: A restore drill completes within 2 hours, returns matching customer counts, and 100% of
  sampled documents match the backup.
- **SC-012**: With 8,000 customers, 95% of first-page searches return in under 1 second and the customer
  list renders within 3 seconds on the office network.
- **SC-013**: The permission matrix passes 100% of allowed and denied checks.
- **SC-014**: The operator and a staff member independently complete start, status, backup, and restore
  from the runbook in a supervised walkthrough.
- **SC-015**: The handover record is signed with date, participants, version, address, and both backup
  locations.
- **SC-016**: 100% of checked weekly off-site copies are complete, readable, and recorded with date and
  destination, and 100% of missing or unreadable rotations are flagged.
- **SC-017**: 100% of duplicate or conflicting house numbers have a recorded office decision and the
  decision is reflected in the migrated data.

## Assumptions

- **Phase boundary**: Phases 1–4 are complete; this phase verifies them and does not add business
  features. Any defect fix follows change control and the constitution.
- **Reference server**: The Windows 10/11 Pro server and LAN HTTPS setup from Phase 1 are the reference.
- **Device set**: One Windows desktop running Chrome or Edge, one Android phone on Android 10+ with
  Chrome, and one iPhone on iOS 15+ with Safari.
- **Real dataset**: The office supplies one workbook of about 8,000 customer rows and a legacy folder
  with the referenced documents.
- **Data freeze**: A short freeze can be agreed for the final import; staff will not edit records during
  it.
- **Backup destination**: A separate attached drive with room for 30 sets exists, plus a removable drive
  for a weekly copy kept at an agreed off-site location. The operator performs the weekly rotation.
- **Restore scope**: The restore drill returns the backup to the same server; bare-metal recovery to new
  hardware is out of scope.
- **Recovery targets**: The office accepts at most 24 hours of data at risk and a 2-hour restore
  window.
- **Evidence ownership**: The office manager signs acceptance; the operator keeps the evidence and
  handover record with the system documentation.
- **Business decisions**: The office owns decisions about real residents, including house-number and
  document conflicts; the builder supplies the exception report and applies the recorded decisions.
- **Support**: Post-handover support hours and a warranty arrangement are separate and not defined here.
- **Backup proof**: Backup reliability is proven by a triggered scheduled run plus 30 generated sets;
  no real overnight wait is required. Continuous nightly reliability after handover remains an
  operational responsibility.
- **Availability**: Verification runs during agreed hours with the office aware that the system may be
  briefly offline during restore testing.
- **Anonymized evidence**: Screenshots and reports used as evidence may include real customer data and
  are stored in the office only.
