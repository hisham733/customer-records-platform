# Contract: Backup Screen UI

**Feature**: `009-backup-control` | **Date**: 2026-11-26

Arabic-only, RTL, administrator-only. No run-now, restore, offsite or file-browsing controls.

## Navigation

| Destination | Route | Visibility |
|---|---|---|
| النسخ الاحتياطي | `/backup` | Administrator only |
| المزيد | `/more` / More sheet | Contains the admin link |

- More shows Backup only to administrators.
- Direct access by a non-administrator is refused by the route and backend.

## Screen layout

Page title: «النسخ الاحتياطي»
Description: «تحكم في النسخ التلقائي واعرف حالة آخر نسخة.»

### Policy section

| Control | Label |
|---|---|
| Enabled | «النسخ التلقائي» |
| Schedule | «وقت النسخ اليومي» |
| Retention | «عدد النسخ الناجحة المحفوظة» |
| Save | «حفظ الإعدادات» |
| Location | «موقع النسخ (للقراءة فقط)» / «يُدار من إعدادات التثبيت» |

- Enabled checkbox; default on.
- Time uses a 24-hour HH:MM input.
- Retention number 1–365, default 30; hint «النسخ الفاشلة والجزئية لا تُحتسب.»
- Read-only location note; no path editing.
- Save calls the API; success toast «تم حفظ إعدادات النسخ.»; Arabic field/general errors; previous
  values remain on failure.
- Name/time/retention changes appear in the 008 Activity log.
- No run-now/restore/offsite buttons.

### Status section

Status card labels:
- «الحالة» with Arabic state labels: **سليم**, **قديم**, **فاشل**, **مفقود**, **قيد التشغيل**, **متوقف**.
- «آخر نسخة ناجحة», «وقت الانتهاء», «العمر», «التحقق», «النسخة القادمة», «آخر فحص للمجدول».
- Verification: «قاعدة البيانات», «المستندات», «ملفات الاستيراد», «البيان» with pass/fail marks.
- Warnings: scheduler missing/stale, stale lock, failed verification, missing/unreadable status.
- No file list, dump contents, customer notes or backup download.

State rules:
- disabled: auto backup off; last result still shown.
- running: lock/partial active.
- failed: latest attempt failed and newer than the last success.
- missing: no successful set.
- stale: newest success older than 26 hours.
- ok: recent success; scheduler warnings may still appear.

### Empty / loading / error

- Loading: «جارٍ تحميل حالة النسخ...»
- No backup yet: show the **مفقود** state and the documented manual backup/restore instruction.
- API error: Arabic alert; do not show a false **سليم**.
- Non-admin: backend 403 and no screen data.

### Accessibility and RTL

- Arabic strings in the catalog; no English headers/labels/errors.
- RTL logical spacing; 44×44 px primary controls; 16px inputs; keyboard focus; reduced motion.
- Status must be understandable without color alone (text + state label).
- Page works at 320–430 px and desktop.
