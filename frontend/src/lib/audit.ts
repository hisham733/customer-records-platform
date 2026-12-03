import { apiRequest } from './api'

export interface AuditActor {
  user_id: string | null
  username: string | null
  full_name: string | null
}

export interface AuditEntity {
  type: string | null
  id: string | null
}

export interface AuditSource {
  ip: string | null
  user_agent: string | null
}

export interface AuditEvent {
  id: string
  occurred_at: string
  actor: AuditActor | null
  action: string
  entity: AuditEntity | null
  metadata: Record<string, unknown>
  source: AuditSource
}

export interface AuditPage {
  items: AuditEvent[]
  page: number
  page_size: number
  total: number
  pages: number
}

export const AUDIT_ACTIONS: { value: string; label: string }[] = [
  { value: 'auth.login_succeeded', label: 'تسجيل دخول ناجح' },
  { value: 'auth.login_failed', label: 'تسجيل دخول فاشل' },
  { value: 'auth.password_changed', label: 'تغيير كلمة المرور' },
  { value: 'customer.created', label: 'إضافة عميل' },
  { value: 'customer.updated', label: 'تعديل عميل' },
  { value: 'customer.deleted', label: 'حذف عميل' },
  { value: 'customer.merged', label: 'دمج عميل' },
  { value: 'customer.owner_changed', label: 'تغيير مالك' },
  { value: 'attachment.uploaded', label: 'رفع مستند' },
  { value: 'attachment.deleted', label: 'حذف مستند' },
  { value: 'attachment.merged', label: 'دمج مستندات' },
  { value: 'attachment.shared', label: 'مشاركة مستند' },
  { value: 'attachment.share_cancelled', label: 'إلغاء مشاركة مستند' },
  { value: 'import.started', label: 'بدء استيراد' },
  { value: 'import.completed', label: 'اكتمال استيراد' },
  { value: 'import.failed', label: 'فشل استيراد' },
  { value: 'user.created', label: 'إضافة مستخدم' },
  { value: 'user.updated', label: 'تعديل مستخدم' },
  { value: 'user.deleted', label: 'حذف مستخدم' },
  { value: 'user.password_reset', label: 'إعادة تعيين كلمة مرور' },
  { value: 'branding.updated', label: 'تعديل المظهر' },
  { value: 'branding.reset', label: 'استعادة المظهر' },
  { value: 'settings.updated', label: 'تعديل الإعدادات' },
]

export const ENTITY_LABELS: Record<string, string> = {
  customer: 'عميل',
  attachment: 'مستند',
  import_job: 'استيراد',
  user: 'مستخدم',
  branding: 'مظهر',
  settings: 'إعدادات',
}

export function auditActionLabel(action: string): string {
  return AUDIT_ACTIONS.find((item) => item.value === action)?.label ?? action
}

export function auditEntityLabel(type: string | null): string {
  return type ? ENTITY_LABELS[type] ?? type : '—'
}

export function auditActorLabel(actor: AuditActor | null): string {
  if (!actor) return 'غير معروف'
  return actor.full_name || actor.username || 'غير معروف'
}

export async function listAuditEvents(params: {
  fromDate?: string
  toDate?: string
  action?: string
  actor?: string
  page?: number
  pageSize?: number
}): Promise<AuditPage> {
  const search = new URLSearchParams()
  if (params.fromDate) search.set('from', params.fromDate)
  if (params.toDate) search.set('to', params.toDate)
  if (params.action) search.set('action', params.action)
  if (params.actor) search.set('actor', params.actor)
  search.set('page', String(params.page ?? 1))
  search.set('page_size', String(params.pageSize ?? 50))
  return apiRequest<AuditPage>(`/api/audit/events?${search.toString()}`)
}
