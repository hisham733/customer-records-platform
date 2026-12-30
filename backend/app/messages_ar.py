from __future__ import annotations

ISSUE_CODE_LABELS = {
    "missing_house": "رقم المنزل مفقود",
    "invalid_house": "رقم المنزل غير صالح",
    "missing_block": "بلوك مفقود",
    "invalid_block": "بلوك غير صالح",
    "invalid_phone": "هاتف غير صالح",
    "location_too_long": "موقع طويل",
    "missing_name": "اسم مفقود",
    "duplicate_house_in_file": "رقم المنزل مكرر في الملف",
    "unexpected_row_error": "خطأ غير متوقع في الصف",
}

ISSUE_LABELS = {
    "invalid_row": "صف غير صالح",
    "duplicate_row": "صف مكرر",
    "missing_file": "ملف مفقود",
    "unmapped_path": "مسار غير معروف",
    "unsafe_path": "مسار غير آمن",
    "directory_reference": "مرجع مجلد",
    "file_too_large": "ملف كبير",
    "file_type_not_allowed": "نوع غير مسموح",
    "empty_file": "ملف فارغ",
    "duplicate_file": "ملف مكرر",
    "copy_failed": "فشل النسخ",
}

ISSUE_MESSAGES = {
    "missing_house": "رقم المنزل مطلوب.",
    "invalid_house": "رقم المنزل يجب أن يحتوي أرقاماً وشرطات فقط.",
    "missing_block": "البلوك مطلوب.",
    "invalid_block": "البلوك يجب أن يكون رقماً أو A أو B فقط.",
    "invalid_phone": "رقم الهاتف غير صالح.",
    "location_too_long": "الموقع أطول من 255 حرفاً.",
    "missing_name": "الاسم مطلوب لعميل جديد.",
    "duplicate_house_in_file": "رقم المنزل مكرر داخل الملف لنفس البلوك.",
    "unexpected_row_error": "تعذرت معالجة الصف.",
    "invalid_row": "البيانات غير صالحة في هذا الصف.",
    "duplicate_row": "رقم المنزل مكرر داخل الملف.",
    "missing_file": "الملف المرجعي غير موجود.",
    "unmapped_path": "المسار لا يطابق أي مسار قديم معروف.",
    "unsafe_path": "المسار غير آمن ولا يمكن استخدامه.",
    "directory_reference": "المرجع يشير إلى مجلد وليس ملفاً.",
    "file_too_large": "حجم الملف يتجاوز 30 م.ب.",
    "file_type_not_allowed": "نوع الملف غير مسموح.",
    "empty_file": "الملف فارغ.",
    "duplicate_file": "هذا الملف نُسخ سابقاً في نفس الاستيراد.",
    "copy_failed": "تعذر نسخ المستند إلى المخزن.",
}

STATUS_LABELS = {
    "matched": "مطابق",
    "missing_in_system": "مفقود في النظام",
    "extra_in_system": "زائد في النظام",
    "field_mismatch": "اختلاف في الحقول",
    "duplicate_source": "مكرر في المصدر",
    "conflict_decision_required": "يحتاج قراراً",
}


def issue_label(code: str) -> str:
    return ISSUE_CODE_LABELS.get(code) or ISSUE_LABELS.get(code, code)


def issue_message(code: str, fallback: str = "") -> str:
    return ISSUE_MESSAGES.get(code, fallback)


def status_label(code: str) -> str:
    return STATUS_LABELS.get(code, code)
