# Feature Specification: Customer Records, Attachments & Mobile Scanning

**Feature Branch**: `003-customers-attachments-scan`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "phase 3" - Phase 3 (Customer CRUD, Attachments & Mobile Scan-to-PDF) of
`customer_records_document_attachment_system_plan.md`.

## Clarifications

### Session 2026-11-23

- Q: When a user deletes a customer that still has documents, which permissions should be required? → A: Both `customers.delete` and `attachments.delete` when documents exist.
- Q: Should a user who can view customers but cannot view attachments still see attachment names and sizes on the customer page? → A: No; `attachments.view` gates the attachment list and opening.
- Q: Should the system accept legacy Word and Excel files (`.doc`, `.xls`) as well as the modern `.docx`/`.xlsx` formats? → A: Yes, keep the current list including legacy DOC and XLS.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find and Manage Customer Records (Priority: P1)

A staff member opens the customer list, searches by house number, name, or note, pages through the
results in house-number order, and opens a record. With the right permission they add a new customer,
correct a record, or delete one.

**Why this priority**: This is the everyday working surface. Every document in the system hangs off a
customer record, so the list, search, and edit flows must come first.

**Independent Test**: With a preloaded dataset of 8,000 customers, search by a house number, a name
fragment, and a note fragment; open a result, create a customer, edit it, and delete it with the
matching permissions.

**Acceptance Scenarios**:

1. **Given** 8,000 customers, **When** the user opens the list, **Then** the first page loads quickly
   and is ordered naturally by house number (`40`, `41`, `41-1`, ..., `43-6`, `44`, `44-6`).
2. **Given** a search term matching part of a house number, name, or note, **When** the user searches,
   **Then** only matching customers are returned, case-insensitively, with the total count shown.
3. **Given** a result list of several pages, **When** the user moves between pages, **Then** no record
   is skipped or repeated while the data is unchanged and the search and sort stay applied.
4. **Given** a user with create permission, **When** they add a customer with a house number that
   normalizes to an existing one, **Then** the attempt is refused and the existing customer is named.
5. **Given** a user with edit permission, **When** they change a house number to one already in use,
   **Then** the change is refused and the original record is unchanged.
6. **Given** a user without the needed permission, **When** they attempt to view, create, edit, or
   delete, **Then** the system refuses and names the missing permission.
7. **Given** a customer with documents, **When** a user with both delete permissions confirms
   deletion, **Then** the customer and its documents are removed together, with a warning before the
   action; a user lacking the document-delete permission is refused.

---

### User Story 2 - Attach Documents to a Customer (Priority: P1)

A staff member opens a customer and uploads one or more documents — a rent receipt, a contract, a
scanned page — each with an optional label. The files appear on the record and can be opened or
downloaded later, and removed when no longer needed.

**Why this priority**: Attaching and retrieving the documents is the core business value the system
replaces (phone photos moved to a PC by hand).

**Independent Test**: Upload a valid PDF and an image, see both listed with size and type, open them,
delete one, and attempt a file over 30 MB.

**Acceptance Scenarios**:

1. **Given** a customer and upload permission, **When** the user uploads two valid files, **Then** both
   are stored, listed with label, file name, size, type, date, and source, and remain after a refresh.
2. **Given** a file of exactly 30 MB (31,457,280 bytes), **When** it is uploaded, **Then** it is
   accepted; a file one byte larger is refused with a clear message.
3. **Given** several files where one is oversized or of an unsupported type, **When** the batch is
   submitted, **Then** the valid files are saved and each rejected file is reported with the reason.
4. **Given** an attachment and delete permission, **When** the user confirms deletion, **Then** the
   file and its link are removed and the record's attachment list refreshes.
5. **Given** a customer with no attachments, **When** the record is opened, **Then** an empty state
   explains that documents can be uploaded or scanned.
6. **Given** a user without upload or delete permission, **When** they attempt the action, **Then** it
   is refused and names the missing permission.
7. **Given** a user who can view the customer but lacks `attachments.view`, **When** they open the
   record, **Then** no attachment names, sizes, labels, or links are shown, and a message explains the
   missing permission.

---

### User Story 3 - Scan Paper Documents with a Phone into One PDF (Priority: P1)

A staff member standing next to a paper file opens the system on a phone, starts a scan, photographs
one or several pages, crops each page to the document edges, improves readability, reviews the page
order, and saves the result as a single PDF attached to the chosen customer.

**Why this priority**: Replacing manual phone-to-PC transfers depends on this flow working on a phone
in the office, over the secure local connection.

**Independent Test**: On a phone over the LAN, scan three pages, crop and enhance them, remove one and
re-add it, save, and confirm a single PDF is attached in the intended order.

**Acceptance Scenarios**:

1. **Given** a phone on the secure office connection and camera permission, **When** the user starts a
   scan, **Then** the camera opens and each capture is added as a page.
2. **Given** captured pages, **When** the user crops a page, **Then** only the cropped area appears in
   the saved PDF, and the original page remains editable until saved.
3. **Given** captured pages, **When** the user applies readability enhancement, **Then** the saved PDF
   reflects the enhanced appearance.
4. **Given** several captured pages, **When** the user reorders or removes pages, **Then** the saved
   PDF follows the final order and contains only the remaining pages.
5. **Given** a finished scan, **When** the user saves it, **Then** one PDF is attached with the
   camera-scan source and the chosen label, and the page count matches the review.
6. **Given** a finished scan whose PDF would exceed 30 MB, **When** the user saves it, **Then** the
   upload is refused with guidance (fewer pages or lower quality) and nothing is attached.
7. **Given** the camera is denied, unavailable, or the page is not served securely, **When** the user
   tries to scan, **Then** a clear message explains the problem and no broken upload occurs.

---

### User Story 4 - Open Attachment Links Directly from a Spreadsheet (Priority: P2)

A staff member shares an exported spreadsheet where each attachment is a clickable link. A colleague
on the office network clicks a link and the document opens in the browser without signing in, while
everything else in the system stays protected.

**Why this priority**: This is how the exported workbook remains useful in daily work, but it depends
on attachments and stable links existing first.

**Independent Test**: Open a valid attachment link in a fresh browser profile with no session; confirm
the document opens, then delete the attachment and confirm the same link no longer works.

**Acceptance Scenarios**:

1. **Given** an attachment, **When** its direct link is opened without a session, **Then** the document
   opens or downloads in the browser with no sign-in prompt.
2. **Given** a PDF or image link, **When** it is opened, **Then** the content is shown inline with the
   correct content type; a spreadsheet or word-processing file is offered as a download.
3. **Given** a link whose attachment was deleted or whose token is unknown, **When** it is opened,
   **Then** the system shows a not-found page and reveals no other data.
4. **Given** any direct link, **When** it is used, **Then** no account list, user management, customer
   list, or other attachment becomes reachable through it.
5. **Given** the system is restarted or rebuilt, **When** an existing direct link is opened, **Then**
   it still resolves to the same document.

---

### Edge Cases

- **Duplicate on create or edit**: A house number that normalizes to an existing one is refused, names
  the existing customer, and leaves the existing record untouched.
- **Deleted customer with documents**: Deletion warns that documents will also be removed and requires
  explicit confirmation plus both the customer-delete and document-delete permissions; after
  confirmation, no orphaned file remains on disk.
- **Storage write fails**: If the file cannot be stored, the record is not created and the user gets a
  clear error; a half-written file MUST NOT be left behind.
- **Database write fails after the file is stored**: The stored file is cleaned up so no unreferenced
  document remains.
- **Attachment metadata hidden without permission**: A user may open a customer record but sees no
  attachment count, name, size, label, or link unless `attachments.view` is granted.
- **Unsafe file name**: File names containing path separators or traversal sequences are stored under a
  generated safe name while the original name is shown for display.
- **Unsupported file type**: The file is refused and the allowed types are listed.
- **Same document uploaded twice**: Allowed; both entries are kept and are independent.
- **Empty file**: A zero-byte file is refused as invalid and nothing is stored.
- **Many attachments**: A customer may hold many documents; the list remains paginated or scrollable
  without loading file contents.
- **Public link after deletion**: The link stops working immediately and cannot be guessed or reused.
- **Public link abuse**: Repeated or malformed token requests are refused; no directory listing and no
  error detail beyond not found.
- **Phone loses connection mid-upload**: The upload fails clearly and can be retried; no partial
  attachment is listed.
- **Phone rotates or locks during capture**: Captured pages already taken are kept in the review step.
- **Very large page count**: A scan that would exceed 30 MB is refused before upload with guidance.
- **Search with no matches**: A clear empty state appears and pagination shows zero results.
- **Page beyond the last page**: The list returns an empty page and offers a way back, rather than an
  error.
- **Two users edit the same customer**: The last saved change wins; the house-number uniqueness rule
  still prevents duplicates.
- **House number with non-numeric base**: It is stored and sorted after numeric house numbers, as in
  Phase 2.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a customer list ordered naturally by house number, with
  pagination and a total result count.
- **FR-002**: The system MUST support case-insensitive search across house number, full name, and
  notes, and MUST keep the active search, sort, and page size when paging.
- **FR-003**: The customer list, search, and pagination MUST remain responsive with at least 8,000
  customers and tens of thousands of attachments.
- **FR-004**: The system MUST provide a customer detail view that includes the customer's fields and,
  only for users with `attachments.view`, its attachments.
- **FR-005**: The system MUST allow creating a customer with a house number and full name, preserving
  the typed house number and enforcing the canonical identity rules from Phase 2.
- **FR-006**: The system MUST refuse a create or edit whose canonical house number already belongs to
  another customer, naming the existing customer, without changing that customer.
- **FR-007**: The system MUST allow editing a customer's name, notes, extra fields, and house number,
  re-validating the house number and its uniqueness.
- **FR-008**: The system MUST allow deleting a customer only after explicit confirmation that warns
  its documents will also be removed. When the customer has documents, the action MUST require both
  `customers.delete` and `attachments.delete`; deletion MUST remove the customer's attachment records
  and stored files.
- **FR-009**: The system MUST enforce `customers.view`, `customers.create`, `customers.edit`, and
  `customers.delete` on the backend for the corresponding actions.
- **FR-010**: The system MUST allow multiple attachments per customer, each with an optional label and
  a recorded original file name, size, content type, source (upload or camera scan), uploader, and
  creation time.
- **FR-011**: The system MUST accept only supported document and image types: PDF, JPEG, PNG, WebP,
  TIFF, DOC, DOCX, XLS, and XLSX. Other types MUST be refused with the allowed list.
- **FR-012**: Every individual file MUST NOT exceed 30 MB (31,457,280 bytes); files above the limit
  MUST be refused with a clear message. A file of exactly 30 MB MUST be accepted.
- **FR-013**: A multi-file upload MUST report a per-file result, saving valid files and reporting each
  rejected file with its reason, without failing the valid files.
- **FR-014**: Stored files MUST use generated, unique, safe names; the original name is kept for
  display. Stored files MUST NOT be overwritten by a later upload.
- **FR-015**: A storage failure MUST NOT create an attachment record, and a database failure after
  storage MUST remove the stored file so no orphan remains.
- **FR-016**: The system MUST list a customer's attachments with label, original file name, size,
  content type, source, uploader, and creation time, without loading file contents into the list. The
  list MUST require `attachments.view`; without it, no attachment metadata is returned.
- **FR-017**: The system MUST allow an authorised user to open or download an attachment and MUST
  enforce `attachments.view`.
- **FR-018**: The system MUST allow deleting an attachment after confirmation, enforcing
  `attachments.delete` and removing both the record and the stored file and invalidating its link.
- **FR-019**: The system MUST enforce `attachments.upload` for uploads and scans.
- **FR-020**: The mobile scanner MUST capture one or more pages through the device camera when the page
  is served securely, with camera permission.
- **FR-021**: The scanner MUST allow cropping each page to the document area and applying a readability
  enhancement, and MUST keep the captured pages editable until the scan is saved.
- **FR-022**: The scanner MUST allow reordering and removing pages before saving.
- **FR-023**: The scanner MUST compile the reviewed pages into a single PDF and MUST refuse to upload
  when that PDF exceeds 30 MB, with guidance to reduce pages or quality.
- **FR-024**: A saved scan MUST be attached to the chosen customer as one PDF with the camera-scan
  source and the chosen label, and MUST require `attachments.upload`.
- **FR-025**: Each attachment MUST have an unguessable direct link token; the link MUST open the
  document without a session and MUST expose only that document.
- **FR-026**: Direct links MUST serve PDFs and images inline with the correct content type and offer
  office files as a download; they MUST NOT allow directory listing or expose any other record,
  account, or administrative capability.
- **FR-027**: A direct link for an unknown or deleted attachment MUST return a not-found response with
  no other information.
- **FR-028**: Direct links MUST remain valid across restarts, rebuilds, and upgrades of the system.
- **FR-029**: Every customer and attachment action MUST be authenticated and permission-checked on the
  backend; an unauthorised action MUST make no change.
- **FR-030**: Validation, duplicate, size, type, storage, and permission failures MUST return clear,
  actionable messages, and the interface MUST show them without losing the user's work.

### Key Entities *(include if feature involves data)*

- **Customer**: The Phase 2 record (identity, raw and canonical house number, natural-sort key, name,
  notes, extra fields, creator, timestamps). This phase exposes it through the interface and links it
  to documents.
- **Attachment**: A stored document belonging to one customer; holds a label, original file name, safe
  stored location, content type, size, source (upload or camera scan), an unguessable direct-link
  token, the uploader, and creation time.
- **Scan Session**: The on-device review state for one document scan: ordered pages, each with its
  crop and enhancement choice, and the compiled PDF awaiting upload. Exists only on the device.
- **Direct Link**: The stable, unguessable address for one attachment that opens only that document
  without a session.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With 8,000 customers, a search returns the first page in under 1 second for 95% of
  queries on the office network.
- **SC-002**: Paging through all results of an unchanged dataset returns every record exactly once, in
  natural house-number order, with 100% accuracy.
- **SC-003**: A user can create a customer in under 2 minutes, and 100% of duplicate house-number
  attempts are refused with the existing customer named.
- **SC-004**: The 30 MB boundary behaves exactly: a 31,457,280-byte file is accepted and a
  31,457,281-byte file is refused, in 100% of trials.
- **SC-005**: In a batch containing valid and invalid files, 100% of valid files are attached and
  100% of rejected files are reported with a reason.
- **SC-006**: A three-page phone scan saves as a single PDF with the reviewed page order and readable
  content in 100% of acceptance runs.
- **SC-007**: An attachment direct link opens without a session in 100% of trials, and 0% of direct
  links expose any other record, account list, or administrative endpoint.
- **SC-008**: A deleted attachment's direct link returns not-found in 100% of trials.
- **SC-009**: 100% of unauthorised customer and attachment actions are refused with the missing
  permission named and make no change.
- **SC-010**: Deleting a customer removes 100% of its attachment records and stored files, with zero
  orphaned files after the action.
- **SC-011**: After a restart or rebuild, 100% of sampled attachment links still open the same
  document.
- **SC-012**: A scan exceeding 30 MB is refused before upload in 100% of trials with guidance, and no
  partial attachment is created.
- **SC-013**: With documents present, 100% of customer-deletion attempts by a user lacking
  `attachments.delete` are refused with no change; users holding both permissions succeed.
- **SC-014**: 100% of attachment-list requests without `attachments.view` return no metadata, and 0%
  disclose a document name, size, label, or link.

## Assumptions

- **Supported types**: PDF, JPEG, PNG, WebP, TIFF, DOC, DOCX, XLS, and XLSX are the allowed document
  and image types; other types are refused.
- **Attachment visibility**: `attachments.view` is required for the attachment list and for opening a
  document; `customers.view` alone reveals no document metadata.
- **30 MB is inclusive**: The cap is 31,457,280 bytes per file, including the compiled scan PDF.
- **Partial batch success**: A multi-file upload saves valid files and reports invalid ones
  individually; it is not all-or-nothing.
- **Customer deletion cascades**: Deleting a customer after explicit confirmation also deletes its
  documents and files, as required by the plan's data model; when documents exist, both
  `customers.delete` and `attachments.delete` are required.
- **Duplicates allowed as separate attachments**: Uploading the same document twice creates two
  independent attachments; no content de-duplication is performed.
- **Direct links do not expire**: Tokens are unguessable and stable for the life of the attachment; no
  expiry or password is added in this phase.
- **No document conversion or OCR**: The system stores and serves files; it does not extract text,
  convert office files, or generate thumbnails.
- **Scanner runs on the device**: Capture, crop, enhancement, reorder, and PDF assembly happen in the
  browser; the server only receives the final PDF.
- **Camera needs the secure connection**: The Phase 1 local HTTPS origin is required for camera access;
  on an insecure origin the scanner explains the problem and does not attempt capture.
- **Last-write-wins editing**: Concurrent edits to one customer are not locked; the later save wins,
  and house-number uniqueness still prevents duplicates.
- **No version history**: Replacing a document is done by adding a new attachment and deleting the old
  one; no version chain is kept.
- **Scale**: About 8,000 customers and tens of thousands of attachments; per-customer attachment counts
  have no fixed limit.
- **Out of scope**: Excel export/import and legacy file ingestion remain Phase 4; user and permission
  management remains Phase 2.
