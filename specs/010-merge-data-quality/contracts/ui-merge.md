# Contract: Merge UI

**Feature**: `010-merge-data-quality` | **Date**: 2026-11-26

Arabic-only, RTL. No automatic/bulk merge, undo button or duplicate dashboard.

## Customer merge

Entry point: customer detail, administrator only, button **دمج عميل**.

| Element | Arabic label / behavior |
|---|---|
| Dialog title | «دمج عميل في هذا السجل» |
| Source search | search/select one customer |
| Preview | source/target house, name, block, notes presence, attachment counts |
| Notes rule | «ستُضاف ملاحظات المصدر بعد ملاحظات الهدف» |
| Extra rule | «قيم الهدف تفوز عند التعارض» |
| Confirmation | «اكتب رقم سكن المصدر للتأكيد» |
| Submit | «دمج العميل» |
| Cancel | «إلغاء» |
| Success | Arabic toast; navigate/refresh target |
| Errors | source=target, missing, conflict, permission, audit/rollback |

- The source must be chosen explicitly; no system guess.
- The admin sees the destructive warning: source will be deleted and cannot be undone.
- The target identity is never edited by the dialog.

## Attachment merge

Entry point: attachment list on customer detail, when ≥2 supported documents and the user has merge +
view + upload permissions.

- Selection mode with checkboxes; 2–20 documents.
- Show source filename, type, size, date.
- Move up/down controls; order is the merge order.
- Label input default «مستند مدمج», max 100.
- Merge button «دمج في PDF»; progress/disabled while working.
- Success notice names the new PDF, page count, and states that originals were kept.
- Errors: invalid/encrypted/corrupt/unsupported, too few/many, output too large, PDF disabled, permission.
- No delete-original option; no automatic merge.
- New output appears in the list with «مدمج» source label; originals remain.

## Permissions and Activity

- Customer merge hidden without admin/`customers.merge`; backend refuses direct calls.
- Attachment merge hidden without `attachments.merge` + view/upload; backend refuses.
- Activity labels:
  - `customer.merged` → «دمج عميل»
  - `attachment.merged` → «دمج مستندات»
- Activity metadata shows house numbers/source IDs/counts/pages/label only; no notes or file contents.

## Accessibility and layout

- Arabic/RTL, 44×44 primary targets, 16 px inputs, safe areas, focus rings, reduced motion.
- 320–430 px and desktop; dialogs/sheets do not horizontally clip.
- Clear destructive confirmation and non-color state text.
