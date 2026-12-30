import { useEffect, useState, type FormEvent } from 'react'

import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { inputClass } from '../components/ui/Field'
import {
  AUDIT_ACTIONS,
  auditActionLabel,
  auditActorLabel,
  auditEntityLabel,
  listAuditEvents,
  type AuditEvent,
  type AuditPage,
} from '../lib/audit'
import { errorMessage } from '../lib/errorMessages'
import { formatDateTime } from '../lib/format'
import { ACTIVITY_LABELS, pageLabel } from '../lib/strings'

const EMPTY_PAGE: AuditPage = { items: [], page: 1, page_size: 50, total: 0, pages: 0 }

const FIELD_LABELS: Record<string, string> = {
  app_name: 'اسم التطبيق',
  app_short_name: 'الاسم المختصر',
  allowed_extensions: 'أنواع المستندات',
  max_file_size_mb: 'الحد الأقصى للحجم',
  full_name: 'المالك',
  role: 'الدور',
  permissions: 'الصلاحيات',
  is_active: 'الحالة',
  accent_color: 'لون التمييز',
  logo: 'الشعار',
  house_number: 'رقم المنزل',
  block: 'البلوك',
  notes: 'ملاحظات',
  extra_fields: 'حقول إضافية',
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function fields(value: unknown): string {
  if (!Array.isArray(value)) return ''
  return value.map((item) => FIELD_LABELS[String(item)] ?? String(item)).join('، ')
}

function details(event: AuditEvent): string {
  const data = event.metadata || {}
  if (event.action === 'customer.merged') {
    return [text(data.source_house_number), text(data.target_house_number)]
      .filter(Boolean)
      .join(' → ')
  }
  if (event.action === 'attachment.merged') {
    return [text(data.label), data.pages !== undefined ? `${text(data.pages)} صفحات` : '']
      .filter(Boolean)
      .join(' · ')
  }
  if (event.action.startsWith('customer.')) {
    const house = text(data.house_number)
    if (event.action === 'customer.owner_changed') {
      return [house, `${text(data.previous_owner)} → ${text(data.new_owner)}`]
        .filter(Boolean)
        .join(' · ')
    }
    if (event.action === 'customer.updated') {
      return [house, fields(data.changed_fields)].filter(Boolean).join(' · ')
    }
    if (event.action === 'customer.deleted') {
      return [house, `المستندات: ${text(data.attachment_count)}`].filter(Boolean).join(' · ')
    }
    return house
  }
  if (event.action.startsWith('attachment.')) {
    return [text(data.filename), text(data.size_bytes), text(data.customer_id)]
      .filter(Boolean)
      .join(' · ')
  }
  if (event.action.startsWith('import.')) {
    return [
      text(data.filename),
      data.total_rows !== undefined ? `الصفوف: ${text(data.total_rows)}` : '',
      data.issues_count !== undefined ? `المشكلات: ${text(data.issues_count)}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
  }
  if (event.action.startsWith('user.')) {
    return text(data.username)
  }
  if (event.action === 'settings.updated') {
    return fields(data.changed_fields)
  }
  if (event.action.startsWith('branding.')) {
    return fields(data.changed_fields)
  }
  if (event.action === 'auth.login_failed') {
    return text(data.reason) === 'account_locked' ? 'الحساب مقفل مؤقتاً' : 'بيانات دخول غير صحيحة'
  }
  return ''
}

export default function ActivityPage() {
  const [filters, setFilters] = useState({ fromDate: '', toDate: '', action: '', actor: '' })
  const [applied, setApplied] = useState(filters)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<AuditPage>(EMPTY_PAGE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    listAuditEvents({
      ...applied,
      page,
      pageSize: 50,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result)
          setError(null)
        }
      })
      .catch((caught) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(caught, 'تعذر تحميل النشاط.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [applied, page])

  function submit(event: FormEvent) {
    event.preventDefault()
    setPage(1)
    setApplied({ ...filters })
  }

  function reset() {
    const empty = { fromDate: '', toDate: '', action: '', actor: '' }
    setFilters(empty)
    setApplied(empty)
    setPage(1)
  }

  const totalPages = Math.max(data.pages, 1)

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">
          {ACTIVITY_LABELS.title}
        </h1>
        <p className="text-sm text-v2-ink-2">
          سجل غير قابل للتعديل لكل تغيير وتسجيل دخول.
        </p>
      </header>

      <Card className="p-3">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="font-medium text-v2-ink">{ACTIVITY_LABELS.from}</span>
            <input
              type="date"
              value={filters.fromDate}
              onChange={(event) => setFilters((current) => ({ ...current, fromDate: event.target.value }))}
              className={inputClass}
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-v2-ink">{ACTIVITY_LABELS.to}</span>
            <input
              type="date"
              value={filters.toDate}
              onChange={(event) => setFilters((current) => ({ ...current, toDate: event.target.value }))}
              className={inputClass}
            />
          </label>
          <label className="text-sm">
            <span className="font-medium text-v2-ink">{ACTIVITY_LABELS.action}</span>
            <select
              value={filters.action}
              onChange={(event) => setFilters((current) => ({ ...current, action: event.target.value }))}
              className={inputClass}
            >
              <option value="">الكل</option>
              {AUDIT_ACTIONS.map((action) => (
                <option key={action.value} value={action.value}>
                  {action.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="font-medium text-v2-ink">{ACTIVITY_LABELS.actor}</span>
            <input
              value={filters.actor}
              onChange={(event) => setFilters((current) => ({ ...current, actor: event.target.value }))}
              className={inputClass}
            />
          </label>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit">{ACTIVITY_LABELS.filter}</Button>
            <Button type="button" variant="secondary" onClick={reset}>
              {ACTIVITY_LABELS.reset}
            </Button>
          </div>
        </form>
      </Card>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="py-6 text-center text-sm text-v2-ink-3">{ACTIVITY_LABELS.loading}</p>
      ) : data.items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-v2-line p-6 text-center text-sm text-v2-ink-3 dark:border-v2-line dark:text-v2-ink-3">
          {ACTIVITY_LABELS.empty}
        </p>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-v2-line text-sm dark:divide-v2-line">
              <thead className="bg-v2-page text-right dark:bg-v2-muted">
                <tr>
                  <th className="px-3 py-3 font-semibold">الوقت</th>
                  <th className="px-3 py-3 font-semibold">المستخدم</th>
                  <th className="px-3 py-3 font-semibold">الإجراء</th>
                  <th className="px-3 py-3 font-semibold">الهدف</th>
                  <th className="px-3 py-3 font-semibold">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-v2-line dark:divide-v2-line">
                {data.items.map((event) => (
                  <tr key={event.id}>
                    <td className="whitespace-nowrap px-3 py-3 text-v2-ink-2">
                      {formatDateTime(event.occurred_at)}
                    </td>
                    <td className="px-3 py-3">{auditActorLabel(event.actor)}</td>
                    <td className="px-3 py-3">{auditActionLabel(event.action)}</td>
                    <td className="px-3 py-3 text-v2-ink-2">
                      {event.entity ? `${auditEntityLabel(event.entity.type)} · ${event.entity.id}` : '—'}
                    </td>
                    <td className="max-w-xs truncate px-3 py-3 text-v2-ink-2">
                      {details(event)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <div className="flex items-center justify-between text-sm text-v2-ink-3">
        <span>{pageLabel(data.page, totalPages)}</span>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            السابق
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            التالي
          </Button>
        </div>
      </div>
    </div>
  )
}
