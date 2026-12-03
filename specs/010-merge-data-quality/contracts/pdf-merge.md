# Contract: Attachment PDF Merge Format

**Feature**: `010-merge-data-quality` | **Date**: 2026-11-26

The merge is server-side and produces one new PDF. Source files are never altered or deleted.

## Accepted sources

| Source type | Handling |
|---|---|
| PDF (`application/pdf`) | Pages copied in selected order; encrypted/corrupt files reject the whole merge |
| JPG/JPEG | Decoded, EXIF orientation applied, rendered centered on an A4 page |
| PNG | Decoded (transparency flattened on white), EXIF orientation applied, rendered centered on A4 |
| DOC/DOCX/XLS/XLSX/other | Rejected as unsupported |

- All sources must belong to the same customer.
- 2–20 unique sources.
- Missing/unreadable source rejects the whole operation.

## Page layout

- PDF pages preserve their existing page size/content.
- Images use A4 portrait or landscape depending on image orientation.
- Uniform margin; image scaled to fit and centered on a white page.
- One output page per source PDF page or image.
- Page count must be >0.

## Output

- MIME `application/pdf`.
- Attachment `source_type=merge`.
- Label default «مستند مدمج», max 100 characters.
- Generated filename `merged-<timestamp>.pdf` (or equivalent sanitized name).
- New public token/link.
- Output bytes must be <= the active policy maximum/30 MB and PDF must be enabled.
- If any check fails, no output row or file is kept; originals remain.

## Errors

| Code | Meaning |
|---|---|
| `too_few_files` | Fewer than 2 unique sources |
| `too_many_files` | More than 20 unique sources |
| `attachment_not_found` | Missing source or source on another customer |
| `invalid_pdf` | PDF cannot be parsed |
| `encrypted_pdf` | Password/encryption prevents merging |
| `unsupported_type` | Source is not PDF/JPG/JPEG/PNG |
| `image_unreadable` | Image cannot be decoded |
| `no_pages` | No valid pages produced |
| `output_too_large` | Output exceeds active/30 MB limit |
| `pdf_disabled` | Active policy disables PDF |
| `label_too_long` | Label >100 characters |

## Processing

- Server-side `pypdf` page copying and `Pillow` image page rendering.
- No temporary file is exposed or retained on failure.
- Audit `attachment.merged` after storage succeeds; rollback/cleanup on failure.
- Existing originals and their public links remain.
