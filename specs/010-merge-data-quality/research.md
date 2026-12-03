# Research: Merge & Data Quality

**Feature**: `010-merge-data-quality` | **Date**: 2026-11-26

All unknowns are resolved from the spec, the 005 reconciliation decisions, the existing 003 attachments,
008 audit and 009 backup behavior. No external research dependency is required.

## 1. Source deletion

**Decision**: Hard-delete the source customer after its attachments move and the audit write succeeds.
The target remains the active record; the source house number is preserved only in audit metadata and
the backup.

**Rationale**: The 005 office decision says `merge` removes the duplicate. Hard delete keeps one active
record per house number and avoids list/search/reconciliation filters that would otherwise need a hidden
state. The 009 backup and 008 audit are the recovery/trace path.

**Alternatives considered**:
- Soft-delete/merged-into alias — requires a new column, all queries/reports to filter, and the unique
  house number remains occupied.
- Keep both records and hide one in the UI — increases accidental access and reporting confusion.

## 2. Transaction and locking

**Decision**: Load target and source `FOR UPDATE` in one transaction, move attachment rows, update the
target, delete the source, write `customer.merged`, then commit. Any failure rolls back everything. A
concurrent merge sees the source disappear and gets a conflict/not-found response.

**Rationale**: The operation moves attachments and destroys a customer; partial state is unacceptable.
Row locks make the concurrency behavior deterministic.

**Alternatives considered**:
- Move files first and update DB later — file/DB divergence on failure.
- No lock — two admins can move/delete the same source and lose attachments.

## 3. Target fields, notes and extra fields

**Decision**:
- Target keeps canonical/raw house number, full name and block.
- If source has notes, append a labeled block to the target notes:
  `— من السجل <source house> (دمج <date>):` followed by the source notes.
- Start with source extra fields, then overlay target extra fields; target wins conflicts, source-only
  keys remain.

**Rationale**: Notes must not be silently lost, but the target's identity and deliberate values take
precedence. A labeled append is readable and auditable without a separate merge notes table.

**Alternatives considered**:
- Target notes only — loses source notes.
- Concatenate all fields — ambiguous and can corrupt target identity.
- Per-field prompt — too much UI for the agreed scope.

## 4. Attachment move and public links

**Decision**: Update each source attachment's `customer_id` to the target; do not change attachment ID,
public token or `stored_path`. Files remain in their existing customer folder on disk.

**Rationale**: Public links are defined by the token, not the folder. Moving rows is atomic and cheap;
copying files would double storage and risk changed identity. The attachment list/detail use the target
customer ID after the move.

**Alternatives considered**:
- Move files into the target folder — unnecessary and failure-prone.
- Recreate attachments — changes IDs/tokens and breaks links.

## 5. Customer merge permission

**Decision**: Add `customers.merge` to the backend permission catalog and require the administrator role
plus this permission. Do not expose it in the standard-user permission picker in this feature.

**Rationale**: The operation destroys a customer. Administrator-only is the safe default; the explicit
flag keeps the backend guard honest and leaves room for a later delegation decision.

**Alternatives considered**:
- Reuse `customers.delete` — also permits deleting records without merging.
- Grant to standard users — outside the approved scope.

## 6. Attachment merge processing location

**Decision**: Merge on the server using `pypdf` for PDF pages and `Pillow` for JPG/PNG page rendering.
The browser sends only the source IDs/order/label and receives the new public attachment.

**Rationale**: One policy/audit path, no large browser memory, and consistent handling of encrypted,
corrupt and oversized files. The server already owns attachment storage and audit.

**Alternatives considered**:
- Browser `pdf-lib` merge — possible (scanner uses it) but memory-heavy for 20 files and has no
  server-side merge audit/policy enforcement.
- PDF-only merge — excludes common image attachments the office has.

## 7. Supported types, order and output

**Decision**: Accept PDF, JPG/JPEG and PNG attachments belonging to the same customer; 2–20 unique
sources. Preserve the order chosen in the UI. The output is a new PDF with a default Arabic label
«مستند مدمج» and `source_type=merge`, plus one new page per PDF page or image.

**Rationale**: These are the document types that can be merged safely without conversion ambiguity.
User order is necessary for multi-page receipts/scans. Originals remain, so no source content is lost.

**Alternatives considered**:
- Include DOC/DOCX/XLS — conversion fidelity and layout risk.
- Created-date order only — cannot fix a wrongly ordered scan.
- Replace originals — destructive and outside scope.

## 8. Page rendering and policy

**Decision**: PDF pages are copied in order. JPG/PNG pages are rendered to A4 portrait/landscape with a
uniform margin, centered and scaled to fit; images are EXIF-oriented and transparency is flattened on
white. The merged bytes must be at or below the active file limit/30 MB and PDF must be enabled in the
active policy. No partial output/file is kept on failure.

**Rationale**: A predictable readable page size and the existing policy keep output compatible with the
30 MB constitution. The active policy already governs uploads/scans/imports.

**Alternatives considered**:
- Preserve arbitrary image pixel dimensions/page size — inconsistent PDFs and larger output.
- Ignore the active lower limit — inconsistent with 008 policy.
- Keep a partial output on failure — risks unusable attachments.

## 9. Attachment merge permission

**Decision**: Add `attachments.merge` to the permission catalog and frontend picker; the backend requires
this flag plus existing document view and upload permissions. Administrators hold it implicitly.

**Rationale**: Merging creates a new document and reads source documents, so it needs both capabilities.
An explicit flag allows the office to grant it to trained staff without giving unrelated rights.

**Alternatives considered**:
- Reuse upload only — merge differs from a normal upload and is easier to audit separately.
- Admin-only — unnecessarily restrictive for daily office work.

## 10. Audit

**Decision**: Add `customer.merged` and `attachment.merged` to the 008 action catalog.
- `customer.merged`: actor, source/target IDs and house numbers, moved attachment count; no notes.
- `attachment.merged`: actor, customer ID, source IDs, output ID, page count, label; no document contents.

**Rationale**: Activity must answer who merged what without duplicating sensitive notes/documents. A
failed audit write rolls back a data-changing merge as with 008.

**Alternatives considered**:
- Rely on attachment/customer delete events alone — cannot reconstruct a merge source/target.
- Store full notes/content — duplicates sensitive data.

## 11. Source type and migration

**Decision**: Migration `0010` extends the attachment `source_type` check with `merge`. No new merge
table or customer column. The merged PDF row uses `source_type=merge`; frontend display maps it to
«مدمج».

**Rationale**: The source type is the only schema constraint the new output violates. The audit event
holds the merge history, and hard delete means no customer merge state column is needed.

**Alternatives considered**:
- Add a `customer_merges` table — no query/reporting need in this feature.
- Reuse `upload` source type — mislabels generated PDFs and weakens audit clarity.

## 12. UI placement

**Decision**:
- Customer detail: admin-only **دمج عميل** action opens a dialog with source search, preview (house/name/
  block/notes/counts), typed source-house confirmation and result.
- Attachment list: selection mode with checkboxes, move up/down, label and **دمج PDF**; only when at least
  two supported documents and merge permission.
- Arabic/RTL labels, progress, errors, 44×44 targets; no English.

**Rationale**: The merge is contextual to the record being kept or the documents being combined; no new
global navigation is needed.

**Alternatives considered**:
- A separate global data-quality page — out of scope (no duplicate dashboard).
- Silent/bulk merge — explicitly excluded.

## 13. Concurrency and failure handling

**Decision**: Customer merge uses row locks and returns a clear conflict/not-found if the source is gone.
Attachment merge validates every source before creating output and deletes the new file on any failure;
source files are untouched. Both operations are single-shot; retries are user-initiated.

**Rationale**: The dangerous failure modes are partial customer move and a partial/zero-length merged
attachment. Atomic DB work and file cleanup prevent both.

**Alternatives considered**:
- Background merge jobs — unnecessary for the bounded sizes and complicates confirmation.
- Auto-retry — could duplicate attachment outputs.

## 14. Testing strategy

**Decision**:
- Backend unit/contract/integration for merge field rules, row locks, rollback, attachment move/link,
  PDF/image combination, order, size/type/encryption errors, permissions and audit.
- Frontend Vitest for dialog/preview/confirmation, attachment selection/reorder and error states.
- Playwright for customer merge, attachment merge, non-permission refusal and Activity entries.
- Regression for 003/005/008/009.

**Rationale**: Merge spans data identity, files, policy and audit; each layer needs direct proof.

**Alternatives considered**:
- UI-only tests — cannot prove atomic moves/links.
- Manual-only tests — slow and unsafe for destructive behavior.

## Resolved unknowns

| Technical Context item | Resolution |
|---|---|
| Source removal | Hard delete after locked move/audit |
| Notes/extras | Append notes; extras target-wins |
| Attachment identity | Move rows, keep tokens/paths |
| PDF engine | Server-side pypdf + Pillow |
| Inputs/order | PDF/JPG/PNG, 2–20, user order |
| Output | New PDF, `source_type=merge`, originals kept |
| Policy | PDF enabled, active limit/30 MB |
| Permissions | `customers.merge` admin-only; `attachments.merge` grantable |
| Audit | `customer.merged`, `attachment.merged` |
| Migration | Extend attachment source type only |
| Scope | No auto/bulk/undo/dashboard |
