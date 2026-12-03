export const APP_NAME = 'سجل العملاء'

export const NAV = {
  customers: 'العملاء',
  add: 'إضافة',
  scan: 'مسح',
  excel: 'إكسل',
  more: 'المزيد',
  owners: 'الملاك',
  table: 'جدول العملاء',
} as const

export const MORE = {
  title: 'المزيد',
  status: 'الحالة',
  owners: 'الملاك',
  table: 'جدول العملاء',
  settings: 'الإعدادات',
  activity: 'النشاط',
  backup: 'النسخ الاحتياطي',
  quality: 'جودة البيانات',
  users: 'المستخدمون',
  account: 'الحساب',
  logout: 'تسجيل الخروج',
} as const

export const FIELDS = {
  name: 'المالك',
  block: 'البلوك',
  housing: 'السكن',
  phone: 'الهاتف',
  location: 'الموقع',
  notes: 'ملاحظات',
} as const

export const OWNERS = {
  title: 'الملاك',
  subtitle: 'كل مالكي السجلات التي تغيّر مالكها؛ اضغط على الاسم لتعيينه.',
  searchPlaceholder: 'ابحث بالسكن أو البلوك أو المالك',
  previous: 'المالك السابق',
  newOwner: 'المالك الجديد',
  changedBy: 'بواسطة',
  restore: 'تعيين',
  restoreTitle: 'تعيين مالك',
  empty: 'لا توجد تغييرات مالك بعد.',
  changeOwner: 'تغيير المالك',
  newOwnerLabel: 'اسم المالك الجديد',
  saved: 'تم تغيير المالك.',
  allOwners: 'كل الملاك',
  current: 'الحالي',
  changes: 'التغييرات',
  lastChange: 'آخر تغيير',
  actions: {
    initial: 'مالك أولي',
    changed: 'تغيير مالك',
    restored: 'استعادة مالك',
  },
} as const

export const TABLE_VIEW = {
  title: 'جدول العملاء',
  subtitle: 'عرض فقط لبيانات العملاء كما في ملف إكسل.',
  searchPlaceholder: 'ابحث في الجدول',
  empty: 'لا يوجد عملاء.',
  capped: 'يُعرض أول 2000 سجل مطابق.',
  documents: 'عدد المستندات',
} as const

export const COMMON = {
  search: 'بحث',
  searchPlaceholder: 'ابحث بالاسم أو البلوك أو السكن أو الملاحظة',
  newCustomer: 'عميل جديد',
  save: 'حفظ',
  saving: 'جارٍ الحفظ...',
  cancel: 'إلغاء',
  edit: 'تعديل',
  delete: 'حذف',
  back: 'رجوع',
  open: 'فتح',
  close: 'إغلاق',
  copyLink: 'نسخ الرابط',
  copied: 'تم نسخ الرابط',
  filterBlock: 'تصفية بالبلوك',
  filterHouse: 'تصفية بالسكن',
  filterOwner: 'تصفية بالمالك',
  filterName: 'تصفية بالاسم',
  filterLocation: 'تصفية بالموقع',
  filterPhone: 'تصفية بالهاتف',
  clearFilters: 'مسح التصفية',
  share: 'مشاركة',
  sharing: 'جارٍ التجهيز...',
  shareRetry: 'اضغط مشاركة مرة أخرى لإتمام الإرسال.',
  shareSaved: 'المشاركة غير مدعومة على هذا المتصفح. تم حفظ الملف؛ أرفقه في واتساب.',
  shareFailed: 'تعذر تجهيز الملف للمشاركة.',
  shareImageHint: 'لإبقاء الصورة بجودتها الأصلية اختر «مستند» داخل واتساب.',
  loading: 'جارٍ التحميل...',
  noResults: 'لا توجد نتائج',
  previous: 'السابق',
  next: 'التالي',
  install: 'تثبيت التطبيق',
  retry: 'إعادة المحاولة',
  saved: 'تم الحفظ.',
  deleted: 'تم الحذف.',
  noPermission: 'لا تملك الصلاحية لهذا الإجراء.',
  unknown: 'غير معروف',
} as const

export function pageLabel(page: number, pages: number): string {
  return `الصفحة ${page} من ${pages}`
}

export function resultsLabel(total: number): string {
  return `${new Intl.NumberFormat('ar-MY-u-nu-latn').format(total)} نتيجة`
}


export const IMPORT_STATUS: Record<string, string> = {
  running: 'قيد التشغيل',
  completed: 'مكتمل',
  failed: 'فشل',
}

export const ISSUE_LABELS: Record<string, string> = {
  invalid_row: 'صف غير صالح',
  duplicate_row: 'صف مكرر',
  missing_file: 'ملف مفقود',
  unmapped_path: 'مسار غير معروف',
  unsafe_path: 'مسار غير آمن',
  directory_reference: 'مرجع مجلد',
  file_too_large: 'ملف كبير',
  file_type_not_allowed: 'نوع غير مسموح',
  empty_file: 'ملف فارغ',
  duplicate_file: 'ملف مكرر',
  copy_failed: 'فشل النسخ',
}

export const ISSUE_MESSAGES: Record<string, string> = {
  invalid_row: 'البيانات غير صالحة في هذا الصف.',
  duplicate_row: 'رقم المنزل مكرر داخل الملف.',
  missing_file: 'الملف المرجعي غير موجود.',
  unmapped_path: 'المسار لا يطابق أي مسار قديم معروف.',
  unsafe_path: 'المسار غير آمن ولا يمكن استخدامه.',
  directory_reference: 'المرجع يشير إلى مجلد وليس ملفاً.',
  file_too_large: 'حجم الملف يتجاوز 30 م.ب.',
  file_type_not_allowed: 'نوع الملف غير مسموح.',
  empty_file: 'الملف فارغ.',
  duplicate_file: 'هذا الملف نُسخ سابقاً في نفس الاستيراد.',
  copy_failed: 'تعذر نسخ المستند إلى المخزن.',
}

export function issueLabel(code: string): string {
  return ISSUE_LABELS[code] ?? code
}

export function issueMessage(code: string, fallback: string): string {
  return ISSUE_MESSAGES[code] ?? fallback
}

export function importStatusLabel(status: string): string {
  return IMPORT_STATUS[status] ?? status
}


export const SETTINGS_LABELS = {
  title: 'الإعدادات',
  appName: 'اسم التطبيق',
  shortName: 'الاسم المختصر',
  allowedTypes: 'أنواع المستندات المسموحة',
  maxSize: 'الحد الأقصى لحجم الملف (م.ب)',
  save: 'حفظ الإعدادات',
  saved: 'تم حفظ الإعدادات.',
  warning: 'إذا كان التطبيق مثبتاً على الهاتف، أزله وأعد إضافته ليظهر الاسم الجديد.',
} as const

export const ACTIVITY_LABELS = {
  title: 'النشاط',
  from: 'من تاريخ',
  to: 'إلى تاريخ',
  action: 'الإجراء',
  actor: 'المستخدم',
  filter: 'تصفية',
  reset: 'إعادة تعيين',
  empty: 'لا توجد أحداث مطابقة.',
  loading: 'جارٍ تحميل النشاط...',
} as const


export const BACKUP_LABELS = {
  title: 'النسخ الاحتياطي',
  description: 'تحكم في النسخ التلقائي واعرف حالة آخر نسخة.',
  enabled: 'النسخ التلقائي',
  schedule: 'وقت النسخ اليومي',
  retention: 'عدد النسخ الناجحة المحفوظة',
  retentionHint: 'النسخ الفاشلة والجزئية لا تُحتسب.',
  save: 'حفظ الإعدادات',
  saved: 'تم حفظ إعدادات النسخ.',
  location: 'موقع النسخ (للقراءة فقط)',
  locationHint: 'يُدار من إعدادات التثبيت.',
  state: 'الحالة',
  lastSuccess: 'آخر نسخة ناجحة',
  finishedAt: 'وقت الانتهاء',
  age: 'العمر',
  verification: 'التحقق',
  nextDue: 'النسخة القادمة',
  scheduler: 'آخر فحص للمجدول',
  noBackup: 'لا توجد نسخة ناجحة بعد. راجع إجراء النسخ اليدوي الموثق.',
  loading: 'جارٍ تحميل حالة النسخ...',
  setsTitle: 'النسخ المتاحة للاستعادة',
  setsEmpty: 'لا توجد نسخ كاملة قابلة للاستعادة بعد.',
  restore: 'استعادة',
  restoreLatest: 'استعادة الأحدث',
  restoreWarning: 'سيُستبدل كل العملاء والمستندات الحالية ببيانات هذه النسخة. ستُنشأ نسخة أمان تلقائياً قبل الاستعادة.',
  restoreConfirm: 'اكتب اسم النسخة للتأكيد',
  restoreStart: 'ابدأ الاستعادة',
  restoreCancel: 'إلغاء',
  restoreRunning: 'جارٍ استعادة النسخة...',
  restoreSuccess: 'تمت الاستعادة بنجاح.',
  restoreFailed: 'فشلت الاستعادة.',
  restoreReload: 'إعادة تحميل النظام',
  restoreLoginHint: 'ستحتاج إلى تسجيل الدخول من جديد ببيانات النسخة المستعادة.',
} as const
