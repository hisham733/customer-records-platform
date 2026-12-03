# Contract: Arabic-only RTL UI

**Feature**: `007-arabic-customer-registry` | **Date**: 2026-11-25

## Language

- Every user-facing string is Arabic: labels, buttons, headings, placeholders, validation, empty,
  loading, error, permission, duplicate, import, offline and install text.
- No English interface text remains. Product names may appear only where unavoidable
  (`Excel` is rendered as `إكسل`; technical identifiers are not shown).
- Customer names and notes may contain Arabic or Latin text; the interface language stays Arabic.

## Direction and typography

- The document is `lang="ar" dir="rtl"`; every page, sheet, dialog and scanner uses right-to-left
  layout.
- Arabic body and heading typography is readable and consistent on iOS, Android and Windows.
- Dates use Arabic month names; house numbers, counts and numeric data keep Latin digits for
  matching and Excel compatibility.
- Logical spacing/position is used so RTL mirrors correctly; house numbers may be rendered in an
  LTR span where needed for readability.

## Customer fields

| Field | Arabic label | Rules |
|---|---|---|
| Name | `الاسم` | Required |
| Block | `البلوك` | Optional; never identity |
| Housing / house number | `السكن` | Required; normalized (`43 -- 6`→`43-6`); unique |
| Note | `ملاحظات` | Optional |

The form, list/card, detail, search, Excel and reconciliation all show the four fields.

## Navigation

- Mobile primary bar: `العملاء`, `إضافة`, `مسح`, `إكسل`, `المزيد`.
- More: `الحالة`, `المستخدمون`, `الهوية البصرية`, `تغيير كلمة المرور`, `تسجيل الخروج`, install hint.
- Desktop: logo, the same primary destinations, and a More/account menu containing the same extra
  items.
- Sign-in and password-change complete to `العملاء`; `/` redirects to the customer list; Status is
  at `/status`.

## Screens

- Customer list: Arabic sticky search with live results; Arabic cards/table; empty/loading/error.
- Customer detail: name, block, housing, note, documents, scan, upload and confirmations in Arabic.
- Add customer: Arabic form on `/customers/new`; save/cancel Arabic.
- Documents/scan: camera, crop, enhance, delete, public-link actions and errors in Arabic.
- Excel: Arabic page, export/import, jobs and issue report.
- Users, Status and Branding: all labels, roles, permissions, status parts, camera check and
  branding controls in Arabic.
- Dialogs/sheets/toasts: Arabic titles, descriptions, buttons and validation; bottom sheet on phone,
  centred dialog on desktop.

## Accessibility and device rules

- WCAG 2.1 AA contrast; 44×44 px minimum targets; visible focus; keyboard and screen reader.
- 320–430 px and desktop; portrait/landscape; safe-area insets; no horizontal clipping.
- Inputs at least 16 px; reduced motion respected; page zoom not disabled.

## Installable app

- Arabic name «سجل العملاء», Arabic description, `lang="ar"`, `dir="rtl"`.
- Standalone display; current logo/icons; install hint; re-add after a name/logo change where
  required.
- The installed shell caches only the interface; API responses and customer data are not cached.

## Out of scope

In-app settings, audit log, backup scheduling, duplicate merge, attachment merge and an editable app
name are 008/009 and do not appear in this UI except as existing screens restyled to Arabic.
