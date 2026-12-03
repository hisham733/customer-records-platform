# Feature Specification: Excel Export, Sync Import & Legacy File Ingestion

**Feature Branch**: `004-excel-sync-legacy-import`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "phase 4" - Phase 4 (Excel Export, Import & Legacy File Ingestion) of
`customer_records_document_attachment_system_plan.md`.

## Clarifications

### Session 2026-11-23

- Q: For a row matching an existing customer, should a blank name be allowed so the import can add documents without rewriting the customer? → A: Yes; a name is required only for new customers, and blank values on existing rows leave fields unchanged.
- Q: If a later import references a legacy file that is already attached to the same customer, what should happen? → A: Always copy again; repeated references across imports are not skipped.
- Q: Who should be able to view import jobs and their issue reports after a run? → A: Any user with `excel.import`, plus administrators.
- Q: What label should a document imported from a legacy file show in the customer's document list? → A: Use the column header when it is descriptive, otherwise the file name without its extension.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Export Customers and Their Documents to Excel (Priority: P1)

A staff member exports the customer list to a spreadsheet. The file contains every customer's fields,
including the house number as entered and its canonical form, any additional columns, and working links
that open each customer's documents in a browser on the office network.

**Why this priority**: The exported workbook is how the office shares and prints the record set, and it
is the bridge from the legacy workflow the system replaces.

**Independent Test**: Export 8,000 customers with documents, open the file in a spreadsheet program, and
click several document links on the office network.

**Acceptance Scenarios**:

1. **Given** customers with documents, **When** an authorised user exports, **Then** the file contains
   one customer row each with the entered and canonical house numbers, name, notes, additional
   columns, and a document count.
2. **Given** an exported file, **When** a document link is clicked, **Then** the document opens in the
   browser without signing in, on the office network.
3. **Given** customers with several documents, **When** the file is opened, **Then** a separate sheet
   lists each document with the customer's house number, label, file name, size, upload date, and link.
4. **Given** a customer with no documents, **When** the file is opened, **Then** the customer still
   appears with a document count of zero and no document rows.
5. **Given** a user without export permission, **When** they request an export, **Then** it is refused
   and names the missing permission.
6. **Given** 8,000 customers, **When** the export completes, **Then** no customer or document is
   truncated, and the file opens cleanly in a spreadsheet program.

---

### User Story 2 - Import and Update Customers from an Excel File (Priority: P1)

A staff member uploads a spreadsheet with customer data. Existing customers are matched by their
canonical house number and updated; new ones are added. Bad rows are reported without stopping the good
ones, and existing documents are never removed.

**Why this priority**: The office already holds its records in spreadsheets; a safe, non-destructive
sync is the fastest way to load and maintain the real data at scale.

**Independent Test**: Import a file mixing valid new rows, valid updates, duplicate house numbers, and
invalid rows; confirm inserts, updates, issues, and untouched attachments.

**Acceptance Scenarios**:

1. **Given** a spreadsheet with 8,000 valid rows, **When** it is imported, **Then** every valid row is
   created or updated and the job reports the counts.
2. **Given** a row whose canonical house number exists, **When** it is imported, **Then** the existing
   customer's name, notes, and additional columns are updated and its documents are left untouched.
3. **Given** a row without a usable house number, or a new row without a name, **When** it is imported,
   **Then** that row is recorded as invalid and the rest of the file continues.
4. **Given** two rows with the same house number in one file, **When** it is imported, **Then** the
   first row is applied and the later row is recorded as a duplicate row and skipped.
5. **Given** an imported row that references a legacy file, **When** the row succeeds, **Then** the file
   is copied and linked to that customer without removing anything already attached.
6. **Given** a spreadsheet that contains links created by this system, **When** it is imported, **Then**
   those links are recognized as existing system links and are not copied again.
7. **Given** a user without import permission, **When** they upload, **Then** it is refused and names
   the missing permission.
8. **Given** a row matching an existing customer with a blank name and a legacy file, **When** it is
   imported, **Then** the document is attached and the customer's existing name and notes are unchanged.

---

### User Story 3 - Pull Legacy Local Files into Managed Storage (Priority: P1)

The spreadsheet references documents stored on the old computer by local path or local file link. On
import, the system finds each file in the mounted legacy folder, checks it, copies valid files into
managed storage, and gives each one a permanent link.

**Why this priority**: Without this, the office would have to re-attach thousands of documents by hand.

**Independent Test**: Build a spreadsheet referencing valid, missing, oversized, and unsafe paths in the
legacy folder; import it and confirm valid copies and precise issues for the rest.

**Acceptance Scenarios**:

1. **Given** a cell with a mapped legacy path to a valid PDF, **When** the row is imported, **Then** the
   file is copied into managed storage, attached to the customer as an imported document, labelled from
   the column header or file name, and given a permanent link.
2. **Given** a cell with a `file://` link, **When** it is imported, **Then** it is treated the same as a
   plain local path.
3. **Given** a referenced file is missing, **When** the row is imported, **Then** the row's data is still
   saved and the missing file is recorded in the issue report.
4. **Given** a referenced file is larger than 30 MB (31,457,280 bytes), **When** it is imported, **Then**
   it is not copied, the customer row still succeeds, and the issue is recorded.
5. **Given** a path that tries to leave the legacy folder, **When** it is imported, **Then** it is refused
   and recorded as an unsafe path; nothing outside the folder is read.
6. **Given** a referenced file of an unsupported type or an empty file, **When** it is imported, **Then**
   it is not copied and the reason is recorded.
7. **Given** the legacy folder is read-only, **When** files are copied, **Then** the originals are left
   unchanged.
8. **Given** the same legacy file is referenced twice in one file, **When** it is imported, **Then** it is
   copied once for that job and the second reference is reported.

---

### User Story 4 - Review the Result of an Import (Priority: P2)

After an import, the staff member sees a summary and a list of every issue with the row, house number,
and reason, and can download or view the report later.

**Why this priority**: A large import is only trustworthy if the office can see exactly what happened to
every row.

**Independent Test**: Run an import containing each issue type, open the job summary, and match the
reported rows and reasons to the input.

**Acceptance Scenarios**:

1. **Given** an import finishes, **When** the user opens the job, **Then** it shows status, total rows,
   created, updated, files copied, and issue counts.
2. **Given** issues occurred, **When** the user views the report, **Then** each issue shows its row
   number, house number when available, type, and a readable message.
3. **Given** an import is still running, **When** the user views the job, **Then** progress is visible and
   the page can be refreshed.
4. **Given** a completed job, **When** the user downloads the report, **Then** the file contains the same
   rows and counts as the screen.
5. **Given** a job from an earlier day, **When** the user opens it, **Then** the summary and issues are
   still available.
6. **Given** a user without `excel.import`, **When** they request a job or report, **Then** it is
   refused and names the missing permission.

---

### Edge Cases

- **Workbook without required columns**: The import is refused before any row is processed, with the
  missing columns named.
- **Duplicate house numbers across a file**: The first row wins; later duplicates are reported and
  skipped.
- **House number written inconsistently**: Spaces and repeated hyphens are normalized exactly as in
  earlier phases; the entered value is kept.
- **Empty or formula-only cells**: Treated as empty; a row missing its house number is invalid, a new
  row missing its name is invalid, and a blank field on an existing customer leaves that field unchanged.
- **Attachment-only row**: An existing customer's house number with blank personal fields and a legacy
  file is valid; only the document is added.
- **Existing documents**: No import path deletes or replaces an existing document.
- **System links in the file**: Links pointing at this system's own document addresses are not treated
  as legacy files and are never copied.
- **Unmapped legacy path**: A path outside every configured mapping is recorded as unmapped, and the
  row's data still saves.
- **Path traversal**: `..` segments, absolute paths outside the mapping, and encoded variants are
  refused.
- **Case and separator differences**: Windows-style backslashes, drive-letter case, and trailing spaces
  are handled when matching a mapping.
- **File exactly 30 MB**: Accepted; one byte more is refused and recorded.
- **File name with unusual characters**: The original name is shown; managed storage uses a safe
  generated name.
- **Copy fails midway**: No partial file and no attachment row remain; the issue is recorded.
- **Same file referenced twice in one job**: Copied once; the repeat is reported.
- **Same file imported again in a later job**: A new copy is attached and earlier copies remain; the
  system does not skip it as a duplicate across jobs.
- **Very large workbook**: The job continues row by row; one bad row never aborts the rest.
- **Interrupted job**: The job is marked failed; already-saved customer rows and documents remain, and a
  re-run does not delete them.
- **Export with no documents**: The customer sheet still includes every customer and the document sheet
  is empty with its headers.
- **Export file opened offline**: Links still point at the office system address; they work when the
  reader is on the office network.
- **Unicode names and notes**: Preserved in export and import.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST export all customer records to a single `.xlsx` workbook, one customer per
  row, containing the entered house number, the canonical house number, full name, notes, and every
  additional column.
- **FR-002**: The export MUST include a separate sheet listing every document with its customer's
  canonical and entered house number, label, original file name, size, upload date, source, and a direct
  link.
- **FR-003**: Every document link in an export MUST be a clickable absolute address that opens the
  document in a browser on the office network without signing in.
- **FR-004**: The export MUST include a document count per customer and MUST include customers with no
  documents.
- **FR-005**: The export MUST preserve the full dataset (at least 8,000 customers and their documents)
  without truncation and MUST open without repair prompts in a common spreadsheet program.
- **FR-006**: The system MUST enforce `excel.export` on the backend for every export request.
- **FR-007**: The system MUST accept `.xlsx` files only for import and MUST enforce `excel.import`.
- **FR-008**: The import MUST require a recognizable house-number column and MUST refuse a workbook
  missing it before processing any row, naming the missing column. A name column is required for new
  customers only.
- **FR-009**: The import MUST match an existing customer by canonical house number and update only the
  fields present in the row; blank fields on an existing row leave that customer's values unchanged. It
  MUST create a customer when no match exists, and a missing name makes only that new row invalid.
- **FR-010**: The import MUST normalize the house number using the existing rules, preserving the
  entered value, and MUST record a row whose house number normalizes to an existing one within the same
  file as a duplicate row and skip it.
- **FR-011**: The import MUST record every invalid row with its row number, house number when available,
  a type, and a readable message, and MUST continue processing the remaining rows.
- **FR-012**: No import or synchronization path may delete, replace, or detach an existing document.
- **FR-013**: Additional spreadsheet columns MUST be preserved as the customer's additional fields, and
  unknown columns MUST be round-tripped on export.
- **FR-014**: The import MUST recognize and ignore links that point at this system's own document
  addresses; they MUST NOT be copied or attached again.
- **FR-015**: The import MUST treat a column whose header starts with `Attachment` or `Document`
  (case-insensitive) as a legacy-file reference column; each non-empty cell may hold a local path or a
  `file://` link.
- **FR-016**: A local legacy path MUST be resolved through configurable prefix mappings to the mounted
  legacy folder; an unmapped path MUST be recorded as an issue and MUST NOT be read.
- **FR-017**: The import MUST refuse and record any path that resolves outside the legacy folder,
  including traversal segments and encoded variants.
- **FR-018**: Each referenced legacy file MUST be validated for existence, non-empty content, supported
  type, and the inclusive 30 MB (31,457,280 bytes) limit before copying.
- **FR-019**: Valid legacy files MUST be copied (not moved) into managed storage with a safe generated
  name, attached to the customer with the imported source, and given a permanent direct link.
- **FR-020**: Missing files, broken links, directories, unsafe paths, unsupported or empty files, and
  oversized files MUST each be recorded as a distinct issue type while the customer row still saves.
- **FR-021**: A failed or partial file copy MUST leave no stored file, no attachment row, and no
  half-applied customer change for that file.
- **FR-022**: A legacy file referenced more than once within one import MUST be copied once, with the
  repeat reported. A reference in a later import MUST be copied again and attached as a new document;
  earlier copies MUST remain untouched.
- **FR-023**: The import MUST run as a tracked job with a status (queued, running, completed, failed),
  progress, and final counts for total rows, created, updated, files copied, and issues.
- **FR-024**: The job MUST expose row-level issues, viewable on screen and downloadable as a file whose
  content matches the screen. Viewing any job or report MUST require `excel.import`; administrators
  always have access.
- **FR-025**: Job summaries and issues MUST remain available after the run and after a restart.
- **FR-026**: An interrupted import MUST be marked failed on restart and MUST NOT remove customers or
  documents already saved.
- **FR-027**: The system MUST reject an import larger than the configured workbook limit with a clear
  message before processing.
- **FR-028**: Export and import MUST enforce their permissions on the backend and MUST refuse an
  unauthorised request without reading or writing customer data.
- **FR-029**: Export and import MUST preserve Unicode names, notes, and additional field values.
- **FR-030**: The import MUST process rows independently so one bad row or one bad file never aborts the
  remaining rows.
- **FR-031**: An imported document's label MUST be the trimmed column header when that header is
  descriptive, and otherwise the original file name without its extension. A header counts as descriptive when it starts with `Attachment`/`Document` and is not just that word or
  the word followed only by a number or separator.

### Key Entities *(include if feature involves data)*

- **Export Workbook**: A generated `.xlsx` with a customer sheet (one row per customer, all fields, and a
  document count) and a document sheet (one row per document with its link).
- **Import Job**: One run of an uploaded workbook; holds the file name, status, progress, start and end
  times, initiator, and counts for rows, creations, updates, files, and issues.
- **Import Issue**: One problem within a job; holds the row number, house number when known, issue type,
  the offending path or value, and a message.
- **Legacy Path Mapping**: A configured rule pairing an old local prefix (for example `C:\LegacyDocs`)
  with a location inside the mounted legacy folder.
- **Imported Document**: An attachment whose source records that it came from an Excel import, with the
  same size, type, label, and permanent link rules as other attachments.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Exporting 8,000 customers with tens of thousands of documents completes in under 2 minutes
  and the workbook opens without repair in 100% of acceptance runs.
- **SC-002**: 100% of document links in an export open the matching document without sign-in from a
  device on the office network.
- **SC-003**: Importing 8,000 rows saves or updates every valid row and records every invalid row, with
  0 valid rows lost.
- **SC-004**: Across a representative import, 100% of existing documents remain attached and 0 are
  deleted, replaced, or detached.
- **SC-005**: Every valid referenced legacy file at or below 31,457,280 bytes is copied and linked, and
  every file above the limit is refused and reported, in 100% of trials.
- **SC-006**: 100% of path-traversal, unmapped, missing, directory, unsupported-type, and empty-file
  references are recorded with the correct issue type and 0 files outside the legacy folder are read.
- **SC-007**: The imported-file count plus the file-issue count equals the number of referenced files
  for 100% of rows in acceptance data.
- **SC-008**: The screen report and the downloaded report contain the same rows and counts in 100% of
  checks.
- **SC-009**: An unauthorised export or import is refused in 100% of attempts and changes nothing.
- **SC-010**: A repeated reference to the same legacy file within one job is copied exactly once, in
  100% of trials.
- **SC-011**: An import interrupted mid-run leaves all previously saved rows and documents intact, and
  the job shows failed, in 100% of trials.
- **SC-012**: A sheet of 8,000 customers with mixed valid and invalid rows finishes with exact counts
  that match an independent recount of the input.
- **SC-013**: 100% of blank-name rows for existing customers apply their documents and leave the
  existing name and notes unchanged; 100% of blank-name new rows are recorded as invalid.
- **SC-014**: 100% of legacy files referenced again in a later import are copied as new attachments,
  and 0 earlier copies are deleted or replaced.
- **SC-015**: 100% of job and report requests by users without `excel.import` are refused, and 0
  customer or issue data is disclosed.
- **SC-016**: 100% of imported documents receive a label matching the header-or-file-name rule, and 0
  documents are labelled with a bare `Attachment`/`Document` header.

## Assumptions

- **Workbook format**: Only `.xlsx` is imported; legacy `.xls` and CSV are out of scope.
- **Two-sheet export**: Customer data is on the main sheet; documents are on a separate sheet with one
  row per document.
- **Export scope**: An export contains all customers; filtering by the current search is not part of this
  phase.
- **Legacy columns**: Columns whose headers start with `Attachment` or `Document` are the file
  reference columns; other columns are customer fields, including additional fields.
- **Imported labels**: A descriptive column header (for example `Attachment Rent Receipt`) becomes the document
  label; a generic header such as `Attachment 1` falls back to the file name without its extension.
- **Path mappings**: The operator configures one or more old-prefix to legacy-folder mappings; a relative
  path is resolved under the legacy folder. Unmapped absolute paths are refused.
- **Duplicate rows in one file**: The first occurrence wins; later duplicates are reported and skipped.
- **Blank update fields**: For an existing customer, blank cells leave the stored name, notes, and
  additional fields unchanged; a new customer still requires a name.
- **Re-import behavior**: A later import is a new job; each legacy reference is copied again, earlier
  copies are never deleted, and duplicates across jobs are expected rather than skipped.
- **System links are inert**: Links to this system's `/f/` addresses are recognized and ignored on import.
- **Asynchronous job**: Import runs in the background with a visible job status; the user can leave and
  return.
- **Workbook size limit**: 50 MB per uploaded workbook; larger files are refused before processing.
- **Files are copied**: Legacy files stay in place; the system keeps its own copy.
- **Report retention**: Job summaries and issues remain until an administrator removes them; no automatic
  purge is set in this phase.
- **Interrupted jobs**: A job cut off by a restart is marked failed; a re-run is safe for data but may
  create a second copy of a file, which the report shows.
- **Source value**: Imported documents record a distinct source of "excel import" so they can be told
  apart from uploads and camera scans.
- **Permissions**: Excel export and import use the existing `excel.export` and `excel.import` flags;
  job and report viewing requires `excel.import`, and administrators always have access. No other
  permission model changes.
- **Out of scope**: Scheduled/automatic imports, two-way live sync, CSV, and cloud storage are not in
  this phase.
