# Contract: Settings and Activity UI

**Feature**: `008-admin-settings-audit` | **Date**: 2026-11-26

Arabic-only, RTL, phone-first. Both screens are administrator-only and appear under **المزيد**.

## Navigation

| Destination | Route | Visibility |
|---|---|---|
| الإعدادات | `/settings` | Administrator only |
| النشاط | `/activity` | Administrator only |
| المستخدمون | `/users` | Administrator only (existing) |
| المظهر | `/branding` | Administrator only (existing) |
| الحالة | `/status` | All signed-in users (existing) |

- More (mobile sheet and desktop More page) shows Settings and Activity only to administrators.
- Direct access by a non-administrator is refused by the route and by the backend.

## Settings screen

Arabic labels:

| Control | Label |
|---|---|
| Page title | «الإعدادات» |
| App name | «اسم التطبيق» |
| Short name | «الاسم المختصر» |
| Allowed types | «أنواع المستندات المسموحة» |
| Max size | «الحد الأقصى لحجم الملف (م.ب)» |
| Save | «حفظ الإعدادات» |
| Reset/cancel | «إلغاء» |
| Installed warning | «إذا كان التطبيق مثبتاً على الهاتف، أزله وأعد إضافته ليظهر الاسم الجديد.» |

Behavior:
- Loads current settings; all 11 extension checkboxes with Arabic labels.
- At least one extension remains checked; the save button/error explains why.
- Max is a whole number 1–30; client-side validation mirrors the backend but the backend remains
  authoritative.
- App/short name show character hints (60/15).
- On save success: Arabic toast «تم حفظ الإعدادات.»; the app name/title/provider refresh; the installed
  warning remains visible after a name change.
- On error: Arabic field/general message from `errorMessage`; the previous values remain.
- A standard user never sees this screen.
- 44×44 px primary actions, 16 px inputs, safe areas, logical spacing, keyboard focus and reduced
  motion are preserved.

## Activity screen

Arabic labels:

| Control | Label |
|---|---|
| Page title | «النشاط» |
| From | «من تاريخ» |
| To | «إلى تاريخ» |
| Action | «الإجراء» |
| Actor | «المستخدم» |
| Filter | «تصفية» |
| Reset | «إعادة تعيين» |
| Empty | «لا توجد أحداث مطابقة.» |
| Loading | «جارٍ تحميل النشاط...» |

Table columns: «الوقت», «المستخدم», «الإجراء», «الهدف», «التفاصيل».

Behavior:
- Newest first; 50 per page by default; Previous/Next with page count.
- Action dropdown uses Arabic labels for the action catalog; actor is a text substring; dates are
  optional and inclusive.
- Unknown/empty actor shows «غير معروف».
- Details show only the minimal metadata: customer house number, filename/size, import counts, user,
  settings/app-name change, never notes, document contents or passwords.
- Sign-in failure rows show the attempted username and no password.
- Loading/empty/error states are Arabic; filters reset to page 1.
- Non-administrators cannot open the route or call the API.

## Dynamic app name and file policy

- The app title, logo text and installable manifest use the saved Arabic name.
- The login screen and every upload picker use the public settings before an admin screen is opened.
- Upload pickers filter to enabled extensions and show «حتى X م.ب لكل ملف».
- The scanner uses the active maximum; a too-large PDF gets an Arabic message naming the limit.
- A disabled type or oversized file is rejected by the backend even if the UI is bypassed.
- Existing attachments of a disabled/oversized type remain available.

## Accessibility and RTL

- All new strings are Arabic and in the catalog; no English labels, errors, empty/loading states or
  table headers.
- RTL logical utilities (`start/end`, `ps/pe`, `ms/me`) are used; no horizontal clipping at 320–430 px.
- Focus rings, labels for every input, 44×44 px primary actions and reduced-motion behavior remain.
- Activity tables scroll horizontally only inside their container on narrow screens.
