# Research: Customer Records, Attachments & Mobile Scanning

**Feature**: `003-customers-attachments-scan` | **Date**: 2026-11-23

All spec clarifications were resolved before planning. These are the Phase 3 design decisions and the
alternatives rejected.

## D1. File type validation

**Decision**: Require both an allowed extension and a matching signature (magic bytes) before storing:
PDF `%PDF`, JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, WebP `RIFF....WEBP`, TIFF `II*\0`/
`MM\0*`, DOC/XLS OLE `D0 CF 11 E0 A1 B1 1A E1`, DOCX/XLSX ZIP `PK\x03\x04`. The extension must be in
the allowlist and the signature must belong to that extension's group. Zero-byte files are refused.

**Rationale**: Extension checks alone let a renamed script or HTML file through, which matters because
office files may be downloaded and PDFs/images are served inline. Signature checks are cheap and need
no extra library or system package on the Windows host.

**Alternatives considered**: `python-magic`/libmagic (extra native dependency, harder on Windows);
extension-only (unsafe); trusting the browser-provided content type (user-controlled).

## D2. Upload handling and the 30 MB cap

**Decision**: Accept multipart uploads, stream each file to a temporary file inside the attachment
root with a bounded read loop, count bytes as they arrive, and abort that file as soon as it exceeds
31,457,280 bytes. Move the temp file into place only after validation and the size check. A request
may carry several files; each is processed and reported independently.

**Rationale**: Reading a 30 MB file into memory per concurrent upload is wasteful and invites memory
pressure. Streaming gives an accurate size check and lets an oversized file be rejected early. The cap
is inclusive, exactly as the constitution states.

**Alternatives considered**: Reading the whole file with `UploadFile.read()` (memory); checking only
the declared `Content-Length` (spoofable, and absent for chunked requests).

## D3. Stored file layout and naming

**Decision**: Store at `ATTACHMENT_ROOT/<customer_uuid>/<attachment_uuid>.<ext>` using a generated
UUID and the validated extension. Keep the original file name only in the database for display.
Never overwrite an existing path.

**Rationale**: Generated names eliminate traversal and collision risks and keep a customer's files
together for inspection and backup. UUIDs make accidental reuse effectively impossible.

**Alternatives considered**: Sanitized original names (collisions, platform-specific characters,
enumeration); flat directory (hard to inspect, huge directory).

## D4. Deletion without orphans

**Decision**: Deletion is two-phase. For an attachment: rename the stored file to a `.deleting`
suffix, delete the row and commit, then unlink the staged file; if the commit fails, rename it back.
For a customer: verify permission, stage every attachment file, delete the customer (rows cascade),
commit, then unlink staged files. Any unlink failure is logged as an orphan with its path for the
runbook; the database remains authoritative.

**Rationale**: A single order of operations cannot make both the database and the filesystem atomic.
Staging makes the common failure (commit error) recoverable and guarantees no visible record points
at a file that is already gone.

**Alternatives considered**: Delete files then rows (failed commit loses files); delete rows then
files (orphans on unlink failure with no record to find them); a background garbage collector only
(no immediate guarantee for SC-010).

## D5. Public direct links

**Decision**: Each attachment gets a 256-bit URL-safe token (43 characters) stored uniquely. Caddy
routes `/f/*` to the backend. `GET /f/{token}` looks up one attachment and returns it with
`Content-Type` from the stored type, `X-Content-Type-Options: nosniff`, and
`Content-Disposition: inline` for PDF/JPEG/PNG/WebP/TIFF or `attachment` for DOC/DOCX/XLS/XLSX.
Unknown or deleted tokens return 404 with no other information.

**Rationale**: The plan requires links that open from an Excel file without sign-in friction, while
the rest of the system stays authenticated. A random token per file is the smallest scoped surface;
Caddy must know the route or the link would be served as a frontend page.

**Alternatives considered**: Signed URLs with an expiry (breaks long-lived spreadsheets); using the
attachment UUID as the token (predictable); serving through an authenticated route (fails the Excel
requirement).

**Note**: Tokens do not expire in this phase; deleting the attachment is the revocation mechanism.

## D6. Customer search and ordering

**Decision**: List with `ORDER BY house_number_sort_key, id`, `LIMIT/OFFSET`, and a separate count.
Search uses case-insensitive substring matching on `raw_house_number`, `canonical_house_number`,
`full_name`, and `notes`. Default page size 50, maximum 200. Query parameters: `q`, `page`,
`page_size`. Invalid page values are clamped or rejected with a clear message.

**Rationale**: The Phase 2 sort key already provides natural ordering; 8,000 rows scanned with a
pattern match comfortably meet the one-second target and avoid a new extension. The count gives the UI
a real total.

**Alternatives considered**: Keyset pagination (more complex UI and total count); trigram indexes (an
extension and migration for little gain at this scale); sorting raw strings (wrong numeric order).

**Follow-up**: If real data grows far beyond 8,000 rows, add a trigram index in a later phase.

## D7. Attachment metadata visibility

**Decision**: The customer detail response contains customer fields only. A separate
`GET /api/customers/{id}/attachments` requires `attachments.view`; without it the response is 403 and
the UI hides the section. Opening a file also requires `attachments.view`.

**Rationale**: Filenames and labels can be sensitive; keeping metadata out of the customer payload
makes accidental disclosure less likely and matches the clarified rule.

**Alternatives considered**: Embedding attachments with an empty list when not permitted (still
reveals the endpoint’s existence but not metadata; more coupling); `customers.view` including
metadata (rejected by clarification).

## D8. Customer deletion permissions

**Decision**: The delete route requires `customers.delete`. When the customer has attachments, the
service additionally requires `attachments.delete` and returns a 403 naming it otherwise; the UI's
confirmation warns that documents will be removed. Both checks are server-side.

**Rationale**: Matches the clarification and prevents destroying files a user could not delete
individually.

**Alternatives considered**: `customers.delete` alone (violates least privilege); requiring manual
attachment removal first (more steps, rejected by clarification).

## D9. Batch uploads and labels

**Decision**: `POST /api/customers/{id}/attachments` accepts one or more `files` and an optional
`label` applied to every file in that request. The response reports each file as stored or rejected
with a reason. The scanner sends exactly one compiled PDF. The UI uploads separately when a user wants
different labels.

**Rationale**: Shared-label multipart is simple and predictable; per-file labels in one request would
require a parallel manifest and fragile index alignment in error reporting.

**Alternatives considered**: One request per file always (more round trips for a simple multi-select,
but the UI may do this internally); a JSON manifest of labels (complex ordering and validation).

## D10. Mobile scanner pipeline

**Decision**: A full-screen scanner flow uses the rear camera, captures each page to a canvas, lets the
user drag a crop rectangle over the page, applies an optional grayscale/contrast enhancement, and
keeps pages in a review list with reorder and remove. Saving assembles JPEG page images into a PDF with
`pdf-lib`, checks `blob.size <= 31,457,280`, and uploads the PDF as one attachment with
source `camera_scan`. The server re-checks the type, size, and permission.

**Rationale**: On-device assembly keeps large pages off the server until the final file, works on a
phone over the LAN, and lets the user catch a too-large result before uploading. `pdf-lib` is a
well-scoped client dependency with no server component.

**Alternatives considered**: Server-side PDF assembly (sends many large images over the LAN); external
scan services (internet dependency, forbidden); saving images as separate attachments (fails the
single-PDF requirement).

## D11. Crop and enhancement implementation

**Decision**: Crop is a pure geometry helper converting a display-space rectangle against a page's
natural dimensions into canvas source coordinates; the editor draws a dimmed overlay and corner
handles with pointer events. Enhancement uses a canvas filter (grayscale + contrast) chosen by a
toggle, applied when rendering the page for the PDF.

**Rationale**: Keeping geometry pure makes it unit-testable without a camera; canvas filters are
supported in the target mobile browsers and require no extra library.

**Alternatives considered**: A cropping library (extra dependency and size); server-side enhancement
(round trip and privacy); no crop/enhance (fails FR-021).

## D12. Concurrency and conflicts

**Decision**: Customer edits are last-write-wins; there is no optimistic-lock version field. The
database unique constraint on the canonical house number remains the final guard. Uploads and deletes
are independent per attachment.

**Rationale**: Matches the spec assumption and keeps the phase bounded; the office uses a small number
of concurrent editors.

**Alternatives considered**: Version columns and 409 conflicts (more UI work, outside the spec).

## D13. Configuration additions

**Decision**: Add `PUBLIC_BASE_URL` (default derived from `SITE_ADDRESS`) for building direct links in
the UI, and `UPLOAD_CHUNK_BYTES` (default 1 MiB) for streaming reads. No new secrets.

**Rationale**: The UI needs absolute links for copy/export readiness, and a chunk size keeps the read
loop explicit and testable.

**Alternatives considered**: Hard-code the site address in the frontend (breaks the IP alternate
name); read the whole file (memory).

## D14. Testing strategy

**Decision**: Unit tests for file signatures, path generation, crop geometry, and PDF assembly.
Contract tests for customer CRUD/search and attachment endpoints with real multipart bodies.
Integration tests with Postgres and a temporary attachment root for the exact 30 MB boundary, partial
batches, cascade file cleanup, public tokens, permission matrix, and an 8,000-record search timing
check. Acceptance tests drive the Compose stack for upload, public link without a session, and the
scanner's PDF upload. Real camera capture is checked manually on a phone in the quickstart.

**Rationale**: The risky behaviours are filesystem/database coordination, size boundaries, and
unauthenticated file serving; only real files and a real database prove them.

**Alternatives considered**: Mocked storage (cannot prove orphan cleanup); browser automation of the
camera (not reliably possible in CI).
