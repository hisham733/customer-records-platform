# Data Model: Customer Records, Attachments & Mobile Scanning

**Feature**: `003-customers-attachments-scan` | **Date**: 2026-11-23

Phase 3 adds one table and one migration. Customers come from Phase 2 and are extended with query and
deletion behaviour, not new columns. The scan session exists only in the browser.

## Migration `0004_attachments`

Creates `attachments` with its constraints and indexes. Downgrade drops the table only; the files on
disk are left for the operator to remove after a downgrade, which the runbook states.

## Table: `attachments`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` | Also the storage file stem |
| `customer_id` | `UUID` | NOT NULL, FK `customers.id` ON DELETE CASCADE, index | One customer has many attachments |
| `label` | `VARCHAR(100)` | NULL | Optional display label, trimmed |
| `original_filename` | `VARCHAR(255)` | NOT NULL | As supplied, for display only; never used as the path |
| `stored_path` | `TEXT` | NOT NULL, unique | Relative path `<customer_id>/<attachment_id>.<ext>` under `ATTACHMENT_ROOT` |
| `mime_type` | `VARCHAR(100)` | NOT NULL | From the validated type, not the client |
| `file_size_bytes` | `BIGINT` | NOT NULL, check `> 0` and `<= 31457280` | Database guard for the 30 MB cap |
| `public_token` | `VARCHAR(64)` | NOT NULL, UNIQUE, index | 256-bit URL-safe token |
| `source_type` | `VARCHAR(20)` | NOT NULL, check in (`upload`, `camera_scan`) | |
| `uploaded_by` | `UUID` | FK `users.id` ON DELETE SET NULL | Audit of who attached it |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

Indexes:

- `ix_attachments_customer_created` on `(customer_id, created_at desc)` for the per-customer list.
- `ux_attachments_public_token` unique on `public_token`.
- `ix_attachments_stored_path` unique on `stored_path` (defensive: no path reuse).

Rules:

- `file_size_bytes` must be exactly the stored byte count; the service checks it while streaming and
  the database check is the final guard.
- `label` is trimmed, at most 100 characters; an empty label is stored as NULL.
- `original_filename` is trimmed to 255 characters for display; a missing name falls back to
  `document.<ext>`.
- `stored_path` never contains `..`, a drive letter, or a leading separator; the service composes it
  from generated values only.
- Deleting a customer cascades these rows; the service stages and removes the files first.

## Customer (Phase 2, reused)

| Field | Role in Phase 3 |
|---|---|
| `canonical_house_number` | Unique identity; duplicate guard on create/edit; search target |
| `raw_house_number` | Preserved display value; search target |
| `house_number_sort_key` | `ORDER BY` for natural list order |
| `full_name`, `notes`, `extra_fields` | Display, edit, and search targets |
| `created_by`, `created_at`, `updated_at` | Shown in the detail view |

No columns are added; the list query uses `house_number_sort_key` plus `id` for stable paging.

## Values and limits

| Value | Rule |
|---|---|
| Maximum file size | 31,457,280 bytes inclusive (30 MB) |
| Maximum upload files per request | 20 (practical UI bound; each reported independently) |
| Maximum page size | 200; default 50 |
| Label | ≤ 100 characters after trimming |
| Public token | 43 URL-safe characters from 256 bits |
| Allowed image types | JPEG, PNG, WebP, TIFF |
| Allowed document types | PDF, DOC, DOCX, XLS, XLSX |
| Source | `upload` or `camera_scan` |

## Storage layout

```text
ATTACHMENT_ROOT/
└── <customer_id>/
    ├── <attachment_id>.pdf
    ├── <attachment_id>.jpg
    └── <attachment_id>.docx
```

During deletion a file is first renamed to `<attachment_id>.<ext>.deleting`; after the database commit
it is unlinked. A `.deleting` file found at startup is an orphan from a failed unlink and is recorded
by the runbook's cleanup check. Generated names are never reused, so an orphan cannot be mistaken for
a live attachment.

## State transitions

**Attachment**:

```text
received ── type check ── fail ──→ rejected (reported, nothing stored)
        └─ stream to temp ── over 30 MB ──→ rejected (temp removed)
        └─ store + insert row ── DB fail ──→ stored file removed (no row)
        └─ live ── delete ──→ staged ├─ row commit ok ──→ unlinked
                                     └─ row commit fails ──→ restored
```

**Customer deletion**:

```text
delete requested ── customers.delete? ── no ──→ 403
                 └─ has attachments? ── yes ── attachments.delete? ── no ──→ 403
                 └─ stage files ── delete customer (cascade rows) ── commit ──→ unlink files
```

**Scan session (client only)**:

```text
idle → capturing (pages) → reviewing (crop/enhance/reorder/remove) → assembling PDF
     → too large (guidance, stays in review) | upload → saved attachment
```

## Relationships

```mermaid
erDiagram
    CUSTOMERS ||--o{ ATTACHMENTS : "has"
    USERS ||--o{ ATTACHMENTS : "uploaded_by"
    ATTACHMENTS {
        uuid id PK
        uuid customer_id FK
        varchar label
        varchar original_filename
        text stored_path UK
        varchar mime_type
        bigint file_size_bytes
        varchar public_token UK
        varchar source_type
        uuid uploaded_by FK
        timestamptz created_at
    }
    CUSTOMERS {
        uuid id PK
        varchar canonical_house_number UK
        varchar raw_house_number
        varchar house_number_sort_key
        varchar full_name
        text notes
        jsonb extra_fields
    }
```

## Mapping from spec entities

| Spec entity | Realization |
|---|---|
| Customer | Phase 2 `customers` row, exposed through list/detail/edit endpoints |
| Attachment | `attachments` row plus one stored file |
| Scan Session | Browser-only page list and crop state; not persisted |
| Direct Link | `/f/{public_token}` resolving to one attachment |

The uploader display name is derived from `users.full_name` at read time; no copy is stored on the
`attachments` row.
