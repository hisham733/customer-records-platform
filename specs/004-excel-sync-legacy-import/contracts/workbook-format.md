# Contract: Workbook Format

**Used by**: export output and import input | **Format**: `.xlsx` only

## Sheets

### `Customers` (export writes, import reads)

| Column | Type | Import behaviour |
|---|---|---|
| `Canonical House Number` | text | Normalized and used to match; a mismatching value is ignored when an entered value exists |
| `Raw House Number` | text (as typed) | Normalized to find the customer; stored as entered when provided |
| `Full Name` | text | Required for new customers; blank leaves an existing name unchanged |
| `Notes` | text | Blank leaves existing notes unchanged |
| `Document Count` | integer | Export-only; ignored on import |
| Any other header | text | Stored in the customer's additional fields under that header |

A workbook is valid when the header row contains at least an entered/raw house number column **or** a
canonical house number column. The `Full Name` column may be absent when every row matches an existing
customer; a new row without a name is an invalid row.

### `Documents` (export only)

| Column | Meaning |
|---|---|
| `Canonical House Number` | Customer identity |
| `Raw House Number` | As entered |
| `Label` | Document label |
| `File Name` | Original file name |
| `Size (bytes)` | Stored size |
| `Source` | `upload`, `camera_scan`, or `excel_import` |
| `Uploaded At` | ISO-like local timestamp |
| `Link` | Absolute `/f/<token>` address, clickable in the spreadsheet |

Import reads only `Customers`; the `Documents` sheet is ignored, and `/f/` links in any cell are treated
as existing system links, not legacy files.

## Header aliases (import)

Matching trims, lower-cases, and collapses spaces/underscores:

| Meaning | Accepted |
|---|---|
| Canonical | `canonical house number`, `canonical_house_number`, `canonical` |
| Entered | `raw house number`, `raw_house_number`, `house number`, `house_no`, `house` |
| Name | `full name`, `full_name`, `name` |
| Notes | `notes`, `note`, `remarks` |

The first matching header wins. Duplicate headers of the same meaning are a workbook error.

## Legacy-file columns

Any header whose trimmed text starts with `Attachment` or `Document` (case-insensitive) is a legacy file
column. Each non-empty cell may contain one of:

- A mapped absolute path, e.g. `C:\LegacyDocs\2024\receipt.pdf`
- A `file://` link, e.g. `file:///C:/LegacyDocs/2024/receipt.pdf`
- A relative path under the legacy root, e.g. `2024/receipt.pdf`

Mapping (`LEGACY_PATH_MAP`) translates the old prefix to a subpath under `LEGACY_IMPORT_ROOT`:

```json
{"C:\\LegacyDocs\\": "", "D:\\Old\\": "archive"}
```

Rules:

- Backslashes are normalised, drive letters are compared case-insensitively, and surrounding spaces are
  trimmed before matching.
- A relative path resolves under the legacy root.
- An absolute path with no matching prefix is `unmapped_path`.
- A resolved path outside the legacy root, including `..` or encoded traversal, is `unsafe_path` and is
  never read.
- A directory is `directory_reference`.
- A path that is a `/f/` link on this system's own address is ignored as an existing system link.

## Imported document label

The trimmed column header is the label unless it is only `Attachment`, `Document`, or either word
followed solely by a number or separator (for example `Attachment 1`, `Document-2`). In that case the
label is the original file name without its extension.

## Cell rules

- Empty cells, whitespace-only cells, and cells whose formula result is empty are treated as blank.
- Unicode text is preserved.
- Values are read as displayed values, not formulas.
- A workbook may contain at most 50,000 data rows and must be at most 50 MB.
- Row numbers in issues are spreadsheet rows, with the header row as row 1.

## Round-trip expectations

- Exporting, editing customer values, and re-importing updates those customers and does not remove
  documents.
- Additional-field headers survive an export/import round trip under the same key.
- Re-importing the same workbook copies referenced legacy files again; earlier copies remain.
