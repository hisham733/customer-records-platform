# Contract: Data Quality UI

**Feature**: `011-data-quality-dashboard` | **Date**: 2026-11-26

Arabic-only, RTL, administrator-only. Read-only page; no inline edits, no automatic/bulk merge.

## Navigation

| Destination | Route | Visibility |
|---|---|---|
| جودة البيانات | `/data-quality` | Administrator only |
| المزيد | `/more` / More sheet | Contains the admin link |

- More shows the link only for administrators.
- Direct access by a non-administrator is refused by the route and backend.

## Page

Title: «جودة البيانات»
Description: «راجع العملاء المحتمل تكرارهم والسجلات التي ينقصها البلوك.»

### Summary cards

- «إجمالي العملاء»
- «مجموعات التكرار المحتمل»
- «عملاء في مجموعات التكرار»
- «عملاء بلا بلوك»

### Duplicate groups

- Section title: «مرشحو التكرار»
- Warning/note: «هذه اقتراحات للمراجعة وليست تكراراً مؤكداً.»
- Group shows representative name and block; member count.
- Members show house, original name, block, document count, «فتح».
- Each member has «اجعله الهدف»; the other member is passed as `mergeSource` to
  `/customers/{target}?mergeSource={source}`.
- The 010 dialog opens with the source preselected; the admin can change it and must type confirmation.
- Pagination with page count.
- Empty: «لا توجد مجموعات تكرار محتملة.»
- No confidence score, no auto merge.

### Missing block

- Section title: «عملاء بلا بلوك»
- Note: «البلوك اختياري؛ هذه قائمة للمراجعة فقط.»
- Rows: house, name, document count, «فتح».
- Pagination; empty state «لا يوجد عملاء بلا بلوك.»
- Links use the normal customer detail/edit flow.

### States

- Loading Arabic text; error Arabic alert; no false empty state on failure.
- Summary/list counts from the same snapshot.
- No data changes from viewing, paging or opening a customer.
- 320–430 px and desktop; RTL logical spacing; 44×44 primary actions.
