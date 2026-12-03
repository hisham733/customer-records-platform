# Contract: Shared Attachment File Policy

**Feature**: `008-admin-settings-audit` | **Date**: 2026-11-26

One policy governs every attachment path. 30 MB (31,457,280 bytes) is the constitutional ceiling; the
administrator can only lower the active limit to a whole number of MB from 1–30.

## Policy value

| Field | Rule |
|---|---|
| allowed_extensions | Non-empty subset of the existing 11: `.pdf`, `.jpg`, `.jpeg`, `.png`, `.webp`, `.tif`, `.tiff`, `.doc`, `.docx`, `.xls`, `.xlsx` |
| max_file_size_bytes | `1..30` MB × 1,048,576; never above 31,457,280 |
| max_file_size_mb | Derived for display/messages |

The policy is loaded once per upload request or import job and passed to all file checks. The backend
is authoritative; the frontend only shows hints and picker filters.

## Direct upload and scanner

1. The extension must be enabled.
2. The file signature must match the extension (existing validation).
3. The size must be at most the active maximum.
4. A failure returns a rejected result and stores no partial row/file.

| Condition | Code | Arabic detail |
|---|---|---|
| Extension disabled/unknown | `file_type_not_allowed` | «نوع الملف غير مسموح. الأنواع المسموحة: …» |
| Contents do not match extension | `file_type_not_allowed` | «محتوى الملف لا يطابق امتداده.» |
| Empty file | `empty_file` | «الملف فارغ.» |
| Above active limit | `file_too_large` | «حجم الملف يتجاوز الحد النشط (X م.ب).» |
| Storage failure | `storage_error` | «تعذر حفظ المستند.» |

- The scanner produces a PDF. If `.pdf` is disabled, saving a scan is rejected with the same type
  message; the UI shows the reason before/after submission.
- The scanner assembly check receives the active maximum; a PDF above it is rejected before upload
  with an Arabic message naming the active limit.
- The multi-file count limit (20) is unchanged.

## Legacy ingestion

For each legacy reference:

| Condition | Result |
|---|---|
| Enabled type and size <= active maximum | copy to managed storage; count as ingested |
| Disabled type | import issue `file_type_not_allowed`, Arabic message; row/file continues |
| Size > active maximum | import issue `file_too_large`, Arabic message with the active MB; row/file continues |
| Missing, unsafe, folder, empty, duplicate | existing issue codes/messages unchanged |
| Copy failure | `copy_failed` issue; valid rows continue |

Legacy files copied by an import are counted in the job-level `import.*` audit event; they do not create
one `attachment.uploaded` event each.

## Existing attachments

- No download/read path re-validates type or size.
- Lowering the maximum or disabling a type does not delete, hide or alter existing attachments.
- An existing file above the new limit remains downloadable; an existing disabled-type file remains
  downloadable.
- The attachment database check remains `<= 31,457,280`; the active limit is enforced on new writes.

## Unchanged limits

- Workbook import: 50 MB / 50,000 rows (separate from attachment policy).
- Attachment count per request: 20.
- 30 MB hard ceiling and the constitution are unchanged; no amendment is required.
- Public links, permissions, scanning and non-destructive Excel rules are unchanged.

## Boundary examples

| Value | Result |
|---|---|
| 1 MB | accepted if enabled/valid; the minimum active setting |
| 30 MB | accepted if enabled/valid; the maximum active setting |
| 30 MB + 1 byte | rejected |
| 0 bytes | rejected as empty |
| 0.5 MB setting | rejected as invalid setting |
| 31 MB setting | rejected as above ceiling |
| Disabled `.doc` | rejected for new uploads; existing `.doc` files still open |
| PDF disabled | new scans rejected; existing PDF attachments still open |
