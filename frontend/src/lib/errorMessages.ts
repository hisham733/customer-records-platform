import { ApiError } from './api'

const FALLBACK = 'تعذر إكمال العملية. حاول مرة أخرى.'

export function errorMessage(error: unknown, fallback: string = FALLBACK): string {
  if (!(error instanceof ApiError)) {
    return fallback
  }

  const context = error.context
  switch (error.code) {
    case 'invalid_credentials':
      return 'اسم المستخدم أو كلمة المرور غير صحيحة.'
    case 'account_locked':
      return 'تم إيقاف الحساب مؤقتاً بعد محاولات دخول خاطئة. حاول لاحقاً.'
    case 'invalid_phone':
      return 'رقم الهاتف غير صالح: أرقام فقط، 9 للجوال أو 6-8 للأرضي، ولا يبدأ بصفر.'
    case 'not_authenticated':
      return 'انتهت الجلسة. سجّل الدخول من جديد.'
    case 'password_change_required':
      return 'يجب تعيين كلمة مرور جديدة قبل متابعة الاستخدام.'
    case 'forbidden':
      return 'لا تملك الصلاحية المطلوبة لهذا الإجراء.'
    case 'not_found':
      return 'العنصر المطلوب غير موجود.'
    case 'validation_error':
      return 'البيانات غير صحيحة. راجع الحقول المطلوبة.'
    case 'username_taken':
      return 'اسم المستخدم مستخدم مسبقاً.'
    case 'last_admin':
      return 'لا يمكن إزالة آخر مدير من النظام.'
    case 'import_already_running':
      return 'هناك عملية استيراد قيد التشغيل. انتظر حتى تنتهي.'
    case 'duplicate_house_number': {
      const name = context.existing_customer_name
      const block = context.existing_block
      if (typeof name === 'string' && name) {
        return typeof block === 'string' && block
          ? `رقم المنزل مسجل مسبقاً في البلوك ${block} باسم ${name}.`
          : `رقم المنزل مسجل مسبقاً باسم ${name}.`
      }
      return 'رقم المنزل مسجل مسبقاً لعميل آخر في هذا البلوك.'
    }
    default:
      return /[\u0600-\u06FF]/.test(error.message) ? error.message : fallback
  }
}
