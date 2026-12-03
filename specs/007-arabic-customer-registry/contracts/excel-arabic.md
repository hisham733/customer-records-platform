# Contract: Arabic Excel and Reconciliation

**Feature**: `007-arabic-customer-registry` | **Date**: 2026-11-25

The office may have Arabic-headed workbooks, the existing English-headed workbooks, or both. Arabic
is the new export standard; English input remains accepted.

## Customer export

Sheet names and headers:

| Sheet | Arabic headers |
|---|---|
| `العملاء` | `البلوك`, `السكن`, `القيمة المدخلة`, `الاسم`, `الملاحظات`, `عدد المستندات` + imported extra columns |
| `المستندات` | `السكن`, `القيمة المدخلة`, `التسمية`, `اسم الملف`, `الحجم (بايت)`, `المصدر`, `وقت الرفع`, `الرابط` |

Rules:

- `البلوك` is the optional block; `السكن` is the normalized house number; `القيمة المدخلة` preserves
  the raw entry.
- The workbook sheet view is right-to-left where the office expects it.
- Document links remain absolute, clickable and scoped as before.
- Exported extras from `extra_fields` remain after the primary columns.
- The export is re-importable.

## Customer import

Accepted customer headers (normalized, case-insensitive; Arabic and English):

| Field | Aliases |
|---|---|
| Block | `البلوك`, `بلوك`, `الحي`, `حي`, `block` |
| Housing/house number | `السكن`, `رقم المنزل`, `رقم السكن`, `house`, `house number`, `house no`, `raw house number`, `canonical house number` |
| Name | `الاسم`, `الاسم الكامل`, `name`, `full name` |
| Notes | `ملاحظات`, `الملاحظات`, `note`, `notes`, `remarks` |
| Legacy files | headers beginning with `attachment`/`document`, and the existing English forms |

Rules:

- The first sheet named `العملاء`, `Customers`, or the active sheet is used.
- Block is optional; missing block is empty and valid.
- A duplicate house number is rejected even when the block differs.
- Valid rows continue when others fail; every failure is an issue row.
- The legacy-file columns keep the existing copy/link/30 MB behavior.
- Existing English-headed files continue to import without conversion.

## Issue report

Headers: `الصف`, `رقم المنزل`, `النوع`, `القيمة`, `الرسالة`. Issue type labels and messages are
Arabic; issue type codes remain stable for tests and mapping.

## Reconciliation

The summary, customers and decisions sheets use Arabic headers and include the block field. Matching
still uses the normalized unique house number; block differences are reported, not used to split
identity. The reconciliation remains independent of the system export.

## Outputs

- `docs/evidence/` and the import/reconciliation files may contain real customer data; they stay in
  the office.
- The acceptance tests update their expected sheet/header names to the Arabic contract.
