# Data Model: Merge & Data Quality

**Feature**: `010-merge-data-quality` | **Date**: 2026-11-26
**Source**: `spec.md` and `research.md`; implementation is in `plan.md`.

## Customer Merge Operation

A one-time, user-initiated merge of one source into one target. It is represented by the resulting
state plus the immutable `customer.merged` audit event; no merge table is added.

| Attribute | Rule |
|---|---|
| target | Existing customer; remains active |
| source | Existing customer; must differ from target; hard-deleted after success |
| target identity | `canonical_house_number`, `raw_house_number`, `full_name`, `block` unchanged |
| target notes | Kept; source notes appended with a labeled block |
| source notes label | `— من السجل <source house> (دمج <date>):` followed by source notes |
| extra fields | Source keys first, target keys overlaid; target wins conflicts; source-only keys remain |
| attachments | Every source attachment row moves to target; ID/token/stored path unchanged |
| source records | Source customer deleted only after attachments move and audit is written |
| confirmation | User types the source house number before submission |
| lock | Source and target selected `FOR UPDATE` in one transaction |
| audit | `customer.merged` with actor, source/target IDs/houses and moved attachment count; no notes |

**Invariants**
- Target house number remains unique and normalized.
- No attachment loses its identity, public token or file.
- The operation is all-or-nothing.
- Source house number is available in audit/backup history, not as an active record.
- One source at a time; no automatic/bulk merge.

## Attachment Merge Operation

A one-time, user-initiated creation of a new PDF from two or more existing attachments on one customer.
Originals remain.

| Attribute | Rule |
|---|---|
| customer | All source attachments must belong to this customer |
| sources | 2–20 unique attachment IDs; user-controlled order |
| accepted source types | PDF, JPG/JPEG, PNG |
| output | One new PDF attachment |
| output label | Default «مستند مدمج»; user-editable; max 100 characters |
| output source type | **merge** |
| output file name | Generated `merged-<timestamp>.pdf` (or sanitized equivalent) |
| output size | Must be >0 and <= active policy maximum/30 MB |
| PDF policy | PDF must be enabled in the active policy |
| originals | Never modified, hidden or deleted |
| public links | Source links unchanged; output receives a new token/link |
| failure | No partial output row/file; source files untouched |
| audit | `attachment.merged` with actor, customer, source IDs, output ID, page count, label; no contents |

**Merge format**
- PDF pages copied in user order.
- JPG/PNG rendered to A4 portrait/landscape, centered, scaled to fit with a uniform margin; image
  orientation applied; transparency flattened on white.
- A valid page count >0; every source must be readable and non-encrypted.
- Output bytes are generated in memory and checked before storage.

## Existing Attachment changes

| Field | Before | After |
|---|---|---|
| `source_type` | `upload`, `camera_scan`, `excel_import` | adds `merge` |
| `id` | generated | unchanged for moved/merged originals |
| `public_token` | unique | unchanged for moved/merged originals |
| `stored_path` | unique | unchanged for moved originals; new for merged output |
| `file_size_bytes` | <= 30 MB | <= active policy/30 MB for new output |

**Migration `0010_attachment_merge_type`**
1. Drop `ck_attachments_source_type`.
2. Recreate it with `source_type IN ('upload', 'camera_scan', 'excel_import', 'merge')`.
3. No data backfill.
4. Downgrade restores the three-value check only after verifying no `merge` rows exist; otherwise the
   downgrade must fail clearly.

No new customer column/table and no change to house-number normalization or attachment limits.

## Audit actions and metadata

| Action | Entity | Metadata |
|---|---|---|
| `customer.merged` | `customer` | `source_id`, `target_id`, `source_house_number`, `target_house_number`, `attachment_count` |
| `attachment.merged` | `attachment` | `customer_id`, `source_ids`, `output_attachment_id`, `pages`, `label` |

Both use the 008 immutable audit event; no notes, document bytes, credentials or session secrets. Failed
audit writes roll back the operation.

## Permissions

- `customers.merge`: backend flag; administrator role + flag required. Not in standard-user picker.
- `attachments.merge`: backend flag; grantable in the user permission picker; backend also requires
  `attachments.view` and `attachments.upload`.
- Administrators hold both implicitly.
- Merge controls are hidden without permission; backend enforcement is mandatory.

## State and failure transitions

```text
Customer merge:
  preview → typed confirmation → locked transaction
    ├─ success: attachments moved → target fields updated → source deleted → audit → commit
    └─ failure: rollback → source/target/attachments unchanged

Attachment merge:
  select/reorder → validate sources/policy → render/merge in memory → size check
    ├─ success: store output row/file → audit → commit
    └─ failure: remove output/temp → originals unchanged
```

**Concurrency**
- Source/target rows are locked; a second merge gets a conflict/not-found.
- Attachment output is created only after all sources validate; a retry is a new user action.
