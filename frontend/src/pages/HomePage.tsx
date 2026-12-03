import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Clock,
  FileSpreadsheet,
  Files,
  FolderOpen,
  HardDrive,
  History,
  Plus,
  ScanLine,
  Upload,
  UploadCloud,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import HouseNumber from '../components/HouseNumber'
import { auditActionLabel, auditActorLabel } from '../lib/audit'
import { formatBytes, formatDate, formatDateTime, formatNumber } from '../lib/format'
import { fetchOverview, type Overview, type OverviewCustomer } from '../lib/overview'
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  KpiCard,
  PageHeader,
  Skeleton,
  StatusDot,
  type Column,
} from '../v2/kit'

const customerColumns: Column<OverviewCustomer>[] = [
  {
    key: 'house',
    header: 'السكن',
    render: (row) => (
      <Link
        to={`/customers/${row.id}`}
        className="font-mono text-sm font-semibold text-v2-action underline-offset-2 hover:underline"
      >
        <HouseNumber value={row.canonical_house_number} />
      </Link>
    ),
  },
  {
    key: 'name',
    header: 'المالك',
    render: (row) => (
      <Link
        to={`/customers/${row.id}`}
        className="flex items-center gap-2 font-medium text-v2-ink underline-offset-2 hover:text-v2-action hover:underline"
      >
        <Avatar name={row.full_name} size="sm" />
        <span>{row.full_name}</span>
      </Link>
    ),
  },
  {
    key: 'docs',
    header: 'المستندات',
    render: (row) => <Badge tone="neutral">{formatNumber(row.attachment_count)}</Badge>,
  },
  {
    key: 'updated',
    header: 'آخر تحديث',
    align: 'end',
    render: (row) => formatDate(row.updated_at),
  },
]

function trend(values: number[] | undefined): number[] | undefined {
  return values && values.some((value) => value > 0) ? values : undefined
}

function QuickAction({
  to,
  icon: Icon,
  label,
  hint,
  accent = 'green',
}: {
  to: string
  icon: LucideIcon
  label: string
  hint: string
  accent?: 'green' | 'navy' | 'brass'
}) {
  const accents = {
    green: 'bg-v2-green-soft text-v2-green',
    navy: 'bg-v2-action/10 text-v2-action',
    brass: 'bg-v2-brass/10 text-v2-brass',
  }[accent]
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-xl border border-v2-line bg-v2-card p-3 text-start transition duration-150 hover:bg-v2-muted"
    >
      <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${accents}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-v2-ink">{label}</span>
        <span className="block truncate text-[11px] text-v2-ink-3">{hint}</span>
      </span>
    </Link>
  )
}

function LoadingState() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-9 w-48" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-16 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const [data, setData] = useState<Overview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    try {
      const result = await fetchOverview(signal)
      setData(result)
      setError(null)
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') {
        return
      }
      setError(caught instanceof Error ? caught.message : 'تعذر تحميل النظرة العامة.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  if (loading && !data) {
    return <LoadingState />
  }

  if (error && !data) {
    return (
      <Card className="p-6 text-center">
        <AlertTriangle className="mx-auto h-6 w-6 text-v2-warning" aria-hidden="true" />
        <p className="mt-3 font-serif text-lg font-bold text-v2-ink">تعذر تحميل النظرة العامة</p>
        <p className="mt-1 text-sm text-v2-ink-2">{error}</p>
        <Button className="mt-4" onClick={() => void load()}>
          إعادة المحاولة
        </Button>
      </Card>
    )
  }

  if (!data) {
    return null
  }

  const qualityIssues = data.data_quality
    ? data.data_quality.duplicate_groups + data.data_quality.missing_block_customers
    : null
  const backupOk = data.backup?.last_success != null

  return (
    <div className="space-y-5">
      <PageHeader
        title="نظرة عامة"
        overline="لوحة التحكم"
        size="lg"
        description="ملخص سجل العملاء والمستندات وآخر النشاط."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => navigate('/customers')}>
              <Users className="h-4 w-4" aria-hidden="true" />
              العملاء
            </Button>
            <Button size="sm" onClick={() => navigate('/customers/new')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              عميل جديد
            </Button>
          </>
        }
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="المؤشرات">
        <KpiCard
          label="العملاء"
          value={formatNumber(data.customers_total)}
          delta="إجمالي السجلات · آخر 8 أسابيع"
          deltaTone="flat"
          icon={Users}
          spark={trend(data.trends?.customers)}
        />
        <KpiCard
          label="المستندات"
          value={formatNumber(data.documents_total)}
          delta="ملف محفوظ · آخر 8 أسابيع"
          deltaTone="flat"
          icon={Files}
          spark={trend(data.trends?.documents)}
        />
        <KpiCard
          label="التخزين المستخدم"
          value={formatBytes(data.storage_bytes)}
          delta="نمو آخر 8 أسابيع"
          deltaTone="flat"
          icon={HardDrive}
          spark={trend(data.trends?.storage)}
        />
        <KpiCard
          label="عمليات الرفع"
          value={formatNumber(data.uploads_this_week)}
          delta="خلال آخر 7 أيام"
          deltaTone="flat"
          icon={UploadCloud}
          spark={trend(data.trends?.uploads)}
        />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="إجراءات سريعة">
        <QuickAction to="/customers/new" icon={UserPlus} label="عميل جديد" hint="إضافة سجل خلال دقيقة" accent="navy" />
        <QuickAction to="/customers?scan=1" icon={ScanLine} label="مسح مستند" hint="تصوير وإرسال كـ PDF" />
        <QuickAction to="/customers" icon={Upload} label="رفع ملفات" hint="PDF أو صور أو Office" />
        <QuickAction to="/excel" icon={FileSpreadsheet} label="استيراد Excel" hint="تحديث جماعي للسجلات" accent="brass" />
      </section>

      <div className={data.activity ? 'grid grid-cols-1 gap-4 xl:grid-cols-3' : ''}>
        <Card className={data.activity ? 'min-w-0 xl:col-span-2' : 'min-w-0'}>
          <div className="flex items-center justify-between gap-2 p-4 pb-3">
            <div>
              <h2 className="font-serif text-lg font-bold text-v2-ink">العملاء</h2>
              <p className="text-xs text-v2-ink-3">مرتبون حسب البلوك ثم السكن</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/customers')}>
              عرض الكل
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          {data.recent_customers.length === 0 ? (
            <div className="p-4 pt-0">
              <EmptyState
                icon={Users}
                title="لا يوجد عملاء بعد"
                description="أضف أول عميل ليظهر هنا."
                action={
                  <Button size="sm" onClick={() => navigate('/customers/new')}>
                    عميل جديد
                  </Button>
                }
              />
            </div>
          ) : (
            <DataTable
              columns={customerColumns}
              rows={data.recent_customers}
              getKey={(row) => row.id}
              onRowClick={(row) => navigate(`/customers/${row.id}`)}
              className="rounded-none border-0 border-t border-v2-line"
            />
          )}
        </Card>

        {data.activity ? (
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-bold text-v2-ink">النشاط</h2>
              <Button variant="ghost" size="sm" onClick={() => navigate('/activity')}>
                <History className="h-4 w-4" aria-hidden="true" />
                السجل
              </Button>
            </div>
            {data.activity.length === 0 ? (
              <p className="mt-3 text-sm text-v2-ink-2">لا يوجد نشاط بعد.</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {data.activity.map((event) => (
                  <li key={event.id} className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-v2-action/10 text-v2-action">
                      <History className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-v2-ink">
                        {auditActionLabel(event.action)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-v2-ink-3">
                        {auditActorLabel(event.actor)} · {formatDateTime(event.occurred_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        ) : null}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-2">
          <h2 className="font-serif text-lg font-bold text-v2-ink">تنبيهات التشغيل</h2>
          <div className="mt-3 divide-y divide-v2-line">
            {data.data_quality ? (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <StatusDot tone={qualityIssues && qualityIssues > 0 ? 'warn' : 'ok'}>
                  جودة البيانات
                </StatusDot>
                <span className="text-xs text-v2-ink-2">
                  {qualityIssues === 0
                    ? 'لا توجد ملاحظات مفتوحة'
                    : `${formatNumber(qualityIssues ?? 0)} ملاحظة مفتوحة`}
                </span>
              </div>
            ) : null}
            {data.backup ? (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <StatusDot tone={backupOk ? 'ok' : 'warn'}>آخر نسخة احتياطية</StatusDot>
                <span className="text-xs text-v2-ink-2">
                  {data.backup.last_success
                    ? formatDateTime(data.backup.last_success.finished_at)
                    : data.backup.last_attempt?.status === 'failed'
                      ? 'فشلت آخر محاولة'
                      : 'لم تُسجّل بعد'}
                </span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-3 py-2.5">
              <StatusDot tone="info">التخزين</StatusDot>
              <span className="text-xs tabular-nums text-v2-ink-2">
                {formatBytes(data.storage_bytes)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <StatusDot tone="ok">المستندات</StatusDot>
              <span className="text-xs tabular-nums text-v2-ink-2">
                {formatNumber(data.documents_total)} ملف
              </span>
            </div>
          </div>
        </Card>

        {data.last_import ? (
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-v2-action" aria-hidden="true" />
              <h2 className="font-serif text-lg font-bold text-v2-ink">آخر استيراد</h2>
            </div>
            <p className="mt-3 truncate text-sm font-semibold text-v2-ink">
              {data.last_import.filename}
            </p>
            <p className="mt-1 text-xs text-v2-ink-3">
              {formatNumber(data.last_import.total_rows)} صفاً ·{' '}
              {formatNumber(data.last_import.issues_count)} ملاحظات
            </p>
            <div className="mt-3 flex items-center gap-2">
              <Badge tone={data.last_import.status === 'completed' ? 'success' : 'warning'}>
                {data.last_import.status === 'completed'
                  ? 'مكتمل'
                  : data.last_import.status === 'failed'
                    ? 'فشل'
                    : 'قيد التشغيل'}
              </Badge>
              <span className="inline-flex items-center gap-1 text-[11px] text-v2-ink-3">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatDateTime(data.last_import.created_at)}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="mt-4 w-full"
              onClick={() => navigate('/excel')}
            >
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              فتح تقرير الاستيراد
            </Button>
          </Card>
        ) : (
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-v2-green" aria-hidden="true" />
              <h2 className="font-serif text-lg font-bold text-v2-ink">ملخص سريع</h2>
            </div>
            <div className="mt-3 space-y-3 text-sm text-v2-ink-2">
              <p className="flex items-center gap-2">
                <Users className="h-4 w-4 text-v2-action" aria-hidden="true" />
                {formatNumber(data.customers_total)} عميلاً ·{' '}
                {formatNumber(data.documents_total)} مستنداً
              </p>
              <p className="flex items-center gap-2">
                <UploadCloud className="h-4 w-4 text-v2-green" aria-hidden="true" />
                {formatNumber(data.uploads_this_week)} عملية رفع في آخر 7 أيام
              </p>
              <Link
                to="/customers"
                className="inline-flex items-center gap-1 text-xs font-semibold text-v2-action underline-offset-4 hover:underline"
              >
                فتح سجل العملاء
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </Card>
        )}
      </div>
    </div>
  )
}
