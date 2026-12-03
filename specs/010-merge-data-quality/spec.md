# Feature Specification: Merge & Data Quality

**Feature Branch**: `010-merge-data-quality`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Feature 010 — Merge & Data Quality. Add an admin-only customer merge and a server-side attachment PDF merge, building on 008 audit/permissions. Customer merge: choose one source customer and merge into a target; target keeps its house number/name/block; target notes remain and source notes are appended with a label; extra fields merge with target winning conflicts; all source attachments move to the target IDs and public links remain valid; source is hard-deleted after typed confirmation; row-lock transaction; rollback if audit/move fails; new customers.merge permission, administrator-only; audit customer.merged with source/target house numbers and attachment count, never notes. Attachment merge: select 2–20 PDF/JPG/PNG attachments on a customer; server-side merge with pypdf/Pillow in user-controlled order; output a new PDF attachment with source_type=merge and a default Arabic label; keep originals; enforce active file policy/30 MB/PDF enabled; reject encrypted/corrupt/unsupported input with no partial output; new attachments.merge permission grantable to users with view/upload; audit attachment.merged with source IDs, output ID, pages and label. Migration 0010 extends the attachment source_type check with merge and adds customer.merged/attachment.merged to the audit catalog. Arabic UI for customer merge preview/confirmation and attachment selection/reorder/merge. Add backend/frontend/Playwright tests, docs and quickstart. No automatic merge, bulk merge, undo UI or duplicate dashboard."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Administrator merges a duplicate customer (Priority: P1)

An administrator finds two customer records that belong to the same resident or household, chooses one as the source and one as the target, reviews what will move, and confirms the merge. The target keeps its identity and every source document is preserved.

**Why this priority**: The office needs a controlled way to apply reconciliation decisions without editing or deleting documents by hand. It removes duplicate records while preserving the target's house number and all evidence.

**Independent Test**: Create two test customers with attachments, notes and extra fields; merge source into target as administrator; confirm target fields, appended source notes, merged extras, moved attachments, working public links, deleted source and the Activity entry.

**Acceptance Scenarios**:

1. **Given** an administrator opens a customer, **When** they choose Merge customer, **Then** they can search/select one source and see a preview with both house numbers, names, blocks, notes presence, attachment counts and what will move.
2. **Given** the preview, **When** the administrator types the source house number to confirm, **Then** the source is merged into the target.
3. **Given** a successful merge, **When** it completes, **Then** the target keeps its house number, name and block; the source notes are appended with a clear label; source-only extra fields are added; conflicting extra fields keep the target value.
4. **Given** the source had documents, **When** the merge completes, **Then** every source document is listed under the target with the same document identity and public link; no document content is deleted.
5. **Given** the source had no documents, **When** the merge completes, **Then** the target remains valid and the source is deleted.
6. **Given** the source and target are the same, **When** the administrator tries to merge, **Then** the request is rejected with an Arabic message.
7. **Given** a non-administrator, **When** they try to merge customers, **Then** the backend refuses and no data changes.
8. **Given** a move or audit write fails, **When** the merge runs, **Then** the whole operation rolls back and the source, target, notes and attachments remain unchanged.
9. **Given** two administrators merge the same source concurrently, **When** both try, **Then** only one succeeds and the other gets a clear conflict error.
10. **Given** a completed merge, **When** the administrator opens Activity, **Then** `customer.merged` shows actor, source/target house numbers and attachment count, but no notes.

---

### User Story 2 - Staff merge selected documents into one PDF (Priority: P1)

A staff member selects two or more PDF, JPG or PNG documents on a customer, orders them, names the result and creates one new PDF, while the originals remain untouched.

**Why this priority**: The office frequently needs one combined document (for example a set of receipts or scanned pages) without deleting or re-uploading the individual originals.

**Independent Test**: Select two PDFs and one image in a chosen order, merge them, and confirm the new PDF order/page count, the original attachments still exist, the active size/type policy applies and Activity records the merge.

**Acceptance Scenarios**:

1. **Given** a customer has at least two supported documents, **When** a permitted user starts a merge, **Then** they can select 2–20 documents, move them up/down, and choose an Arabic label with a sensible default.
2. **Given** the selected order, **When** the user merges, **Then** the new PDF follows that order and is attached to the same customer.
3. **Given** a successful merge, **When** it completes, **Then** the new attachment has source type **merge**, the original attachments remain, and their public links are unchanged.
4. **Given** the active policy disables PDF or the output exceeds the active/30 MB limit, **When** the user merges, **Then** the operation is rejected with an Arabic message and no new attachment or partial file is created.
5. **Given** an encrypted or corrupt PDF or an unsupported type, **When** the user merges, **Then** the whole operation is rejected with a clear Arabic reason; no partial PDF is stored.
6. **Given** fewer than 2 or more than 20 selected documents, **When** the user starts, **Then** the action is refused.
7. **Given** a user lacks the merge permission or document view/upload permission, **When** they try, **Then** the backend refuses.
8. **Given** a completed merge, **When** the administrator opens Activity, **Then** `attachment.merged` shows the source IDs, output ID, page count and label, but no document contents.

---

### User Story 3 - Existing data, links and accountability stay intact (Priority: P2)

The office can trust that merging changes only the chosen records and that every merge is accountable, while identity, limits and existing documents remain safe.

**Why this priority**: A merge is destructive at the customer-record level; preserving attachment IDs, public links, target identity and the audit trail is what makes it safe to use.

**Independent Test**: Before/after a customer merge, open every moved public link and compare attachment IDs; check the target's fields, source deletion, permissions, Activity and regression limits.

**Acceptance Scenarios**:

1. **Given** source attachments with public links, **When** they move to the target, **Then** the same links open the same documents without a new token.
2. **Given** a target with existing documents and notes, **When** a source is merged, **Then** the target's documents stay and its notes/extra fields are not lost.
3. **Given** a source with a house number, **When** it is deleted by merge, **Then** the target keeps its unique house number and the source number is available only as merge history, not as an active record.
4. **Given** any merge, **When** it succeeds, **Then** Activity records the actor, time, source/output identifiers and counts, without customer notes or document contents.
5. **Given** the permission matrix, **When** a standard user lacks merge rights, **Then** merge controls are hidden and the backend refuses direct requests.
6. **Given** the 30 MB limit, house-number normalization and public-link behavior, **When** merge is used, **Then** those rules are unchanged.

---

### Edge Cases

- Source and target are the same customer; rejected.
- Source or target no longer exists when the merge starts; rejected with a conflict/not-found message.
- Source has zero attachments; merge is still valid.
- Target has no notes and source has notes; source notes become the target notes with a merge label.
- Both have notes; target notes stay first and source notes are appended with a dated house label.
- Extra fields conflict; target wins, source-only keys are added; the preview makes this clear.
- Source and target both have attachments with identical filenames; both remain, with distinct attachment identities/links.
- Two simultaneous merges target the same source; one succeeds, one receives a conflict and changes nothing.
- Audit write fails during the customer merge; the transaction rolls back completely.
- The source deletion fails after attachments moved; the transaction rolls back.
- Attachment merge receives 1 or 21 documents; rejected.
- One selected attachment is missing, belongs to another customer or is unreadable; rejected.
- A selected PDF is encrypted/corrupt or an image cannot be decoded; rejected with no partial output.
- Output PDF exceeds the active/30 MB limit; rejected and originals remain.
- PDF is disabled in settings; attachment merge is unavailable/rejected.
- Label is blank or too long; default or validation applies.
- The user loses permission or session mid-merge; operation fails safely.
- An existing public link is opened after a customer merge; it still resolves.
- A source has legacy/imported documents; they move and remain visible.
- No automatic, bulk or scheduled merge runs; every merge is user-initiated.

## Requirements *(mandatory)*

### Functional Requirements

#### Customer merge

- **FR-001**: System MUST allow an administrator to merge exactly one source customer into one target customer.
- **FR-002**: Customer merge MUST require an explicit merge permission and MUST be administrator-only.
- **FR-003**: The target MUST keep its canonical/raw house number, full name and block.
- **FR-004**: Target notes MUST remain; source notes MUST be appended with a clear label naming the source house number and merge date.
- **FR-005**: Source extra fields MUST be merged into the target; on conflicts the target value MUST win; source-only fields MUST be added.
- **FR-006**: ALL source attachments MUST move to the target, preserving attachment identity, public token and public link.
- **FR-007**: The source customer MUST be hard-deleted only after its attachments are moved and the target is updated.
- **FR-008**: The merge MUST be one transaction with row locking; if any move, update, delete or audit write fails, all changes MUST roll back.
- **FR-009**: System MUST reject a source/target pair where both are the same customer, either is missing, or a concurrent merge has already consumed the source.
- **FR-010**: Customer merge MUST require a typed confirmation of the source house number before execution.
- **FR-011**: System MUST record `customer.merged` with actor, time, source/target IDs, source/target house numbers and moved-attachment count; it MUST NOT record notes or document contents.
- **FR-012**: Merge controls MUST be hidden for non-administrators and every merge request MUST be refused by the backend without the permission.

#### Attachment merge

- **FR-013**: System MUST allow a permitted user to select 2–20 existing attachments on one customer and create one new PDF.
- **FR-014**: Attachment merge MUST require an explicit merge permission plus the existing document view and upload permissions.
- **FR-015**: Supported inputs MUST be PDF, JPG/JPEG and PNG only; other types MUST be rejected.
- **FR-016**: The user MUST control the order of selected documents and the new PDF MUST preserve that order.
- **FR-017**: The new attachment MUST be a PDF with source type **merge**, a default Arabic label, and a user-editable label.
- **FR-018**: The original attachments MUST remain unchanged with their public links intact.
- **FR-019**: The output MUST obey the active file policy: PDF enabled, output at or below the active limit and never above 30 MB; a violation MUST create no partial attachment or file.
- **FR-020**: Encrypted, corrupt, unreadable or unsupported inputs MUST reject the whole operation with an Arabic reason.
- **FR-021**: System MUST record `attachment.merged` with actor, customer, source IDs, output ID, page count and label; it MUST NOT record document contents.
- **FR-022**: Merge controls MUST be hidden without permission and the backend MUST enforce every request.

#### Shared

- **FR-023**: System MUST add the merge source type and merge audit actions through migration 0010 without changing existing customer identity or document data.
- **FR-024**: The Customer and Attachment merge UI MUST be Arabic and RTL with clear preview, confirmation, progress, empty/error states and no English interface text.
- **FR-025**: No automatic merge, bulk merge, undo UI, duplicate-candidate dashboard, house-number normalization change or deletion of original documents by attachment merge is part of this feature.
- **FR-026**: Existing permissions, 30 MB ceiling, public links, search, Excel, backup and audit behavior MUST remain unchanged except for the explicit merge additions.

### Key Entities

- **Customer Merge Operation**: A confirmed source-to-target merge; records source/target identities, note/extra-field decisions, moved attachment count, actor and time.
- **Attachment Merge Operation**: The selected source attachments, chosen order, output PDF attachment, page count, label, actor and time.
- **Customer, Attachment, Audit Event**: Existing records; merge preserves customer target identity and attachment identity/public links, and writes a new immutable Activity entry.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of test customer merges keep the target's house number/name/block, delete the source, and preserve all source attachments under the target.
- **SC-002**: 100% of moved attachment public links still open the same document after merge.
- **SC-003**: 100% of tested note/extra-field cases follow the documented rules with no target loss; zero source notes are silently discarded.
- **SC-004**: 100% of customer merges produce one Activity entry with actor, source/target house numbers and attachment count; zero note text appears.
- **SC-005**: 100% of attachment merges with 2–20 supported files produce a new PDF in the chosen order and leave every original attachment and link intact.
- **SC-006**: 100% of policy/type/encryption/corruption boundary cases are rejected with an Arabic reason and zero partial output.
- **SC-007**: 100% of non-administrator or unpermitted merge attempts are refused by the backend.
- **SC-008**: Concurrent attempts on the same source produce one success and one safe conflict; no partial state remains.
- **SC-009**: The merge screens are Arabic/RTL, usable at 320–430 px and desktop, with clear preview/confirmation.
- **SC-010**: 0 automatic, bulk or scheduled merges occur; all tests are user-initiated.
- **SC-011**: Existing 008/009 permissions, audit, settings, backup, 30 MB and public-link regression tests continue to pass.
- **SC-012**: Browser acceptance covers customer merge, attachment merge, permission refusal and the Activity entries.

## Assumptions

- Customer merge is hard-delete for the source; the audited history and the backup are the recovery path. There is no undo UI.
- One source is merged at a time; bulk merge and automatic duplicate detection are out of scope.
- The target is explicitly chosen by the administrator; the system does not guess the survivor.
- Source notes are appended after target notes with a labeled separator; target extra-field values win conflicts.
- Attachment rows move in the database; physical files may remain under their original storage paths and are still reachable, backed up and public-link compatible.
- Attachment merge runs on the office server using the existing attachment storage and active file policy; originals are kept.
- Supported attachment-merge inputs are PDF, JPG/JPEG and PNG; DOC/DOCX/XLS/XLSX and other types are not merged.
- The output PDF must be enabled by the active settings policy and must not exceed the active limit/30 MB.
- The merge permissions are explicit; customer merge is admin-only while attachment merge can be granted to a user who also has document view/upload.
- 30 MB, house-number identity, public links, Excel, backup and 008/009 audit remain unchanged.
- The reference server remains the LAN Windows/Docker host; the feature adds no internet dependency.
- The office accepts that a merge is a deliberate, single-record destructive action; backups are taken before the real data merge.
