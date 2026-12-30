import {
  Building2,
  ChevronRight,
  Clock,
  ExternalLink,
  GitMerge,
  History,
  MapPin,
  Pencil,
  Phone,
  ScanLine,
  Trash2,
  UserCog,
  X,
} from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'

import AttachmentList from '../components/AttachmentList'
import CustomerMergeDialog from '../components/CustomerMergeDialog'
import CustomerForm from '../components/CustomerForm'
import HouseNumber from '../components/HouseNumber'
import UploadDropzone from '../components/UploadDropzone'
import { auditActionLabel, auditActorLabel, listAuditEvents, type AuditEvent } from '../lib/audit'
import { useCan } from '../lib/auth'
import {
  changeOwner,
  deleteCustomer,
  getCustomer,
  listOwnerHistory,
  updateCustomer,
  type Customer,
  type CustomerCreatePayload,
  type OwnerHistoryPage,
} from '../lib/customers'
import { CUSTOMER_MERGING_ENABLED } from '../lib/features'
import { inputClass } from '../components/ui/Field'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { formatDate, formatDateTime, formatNumber } from '../lib/format'
import { formatCoordinates } from '../lib/geo'
import MapLink from '../components/MapLink'
import { FIELDS, OWNERS, UNKNOWN_OWNER_NAME } from '../lib/strings'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Segmented,
  Skeleton,
} from '../v2/kit'

const ScannerModal = lazy(() => import('../components/ScannerModal'))

type Tab = 'overview' | 'documents' | 'activity'

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-v2-line/70 py-2.5 last:border-0">
      <span className="text-xs text-v2-ink-3">{label}</span>
      <span className="text-sm font-medium text-v2-ink">{value}</span>
    </div>
  )
}

export default function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const fromState = (location.state as { from?: unknown } | null)?.from
  const backTo =
    typeof fromState === 'string' && fromState.startsWith('/') && !fromState.startsWith('//')
      ? fromState
      : '/customers'
  const can = useCan()
  const { confirm, toast } = useDialog()
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [formDirty, setFormDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [scanOpen, setScanOpen] = useState(false)
  const [mergeOpen, setMergeOpen] = useState(false)
  const [ownerOpen, setOwnerOpen] = useState(false)
  const [ownerName, setOwnerName] = useState('')
  const [ownerBusy, setOwnerBusy] = useState(false)
  const [ownerError, setOwnerError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('overview')
  const [activity, setActivity] = useState<AuditEvent[] | null>(null)
  const [activityLoading, setActivityLoading] = useState(false)
  const [ownerHistory, setOwnerHistory] = useState<OwnerHistoryPage | null>(null)

  const canUpload = can('attachments.upload')
  const canViewDocs = can('attachments.view')
  const canMerge = CUSTOMER_MERGING_ENABLED && can('customers.merge')
  const canAudit = can('audit.view')
  const scanRequested = searchParams.get('scan') === '1'
  const mergeSource = searchParams.get('mergeSource')

  const load = useCallback(async () => {
    if (!id) return
    try {
      setCustomer(await getCustomer(id))
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تحميل العميل.'))
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (scanRequested && canUpload) {
      setScanOpen(true)
    }
  }, [scanRequested, canUpload])

  useEffect(() => {
    if (mergeSource && canMerge) {
      setMergeOpen(true)
    }
  }, [mergeSource, canMerge])

  const ownerCustomerId = customer?.id
  const ownerCustomerName = customer?.full_name

  useEffect(() => {
    if (!ownerCustomerId) {
      setOwnerHistory(null)
      return
    }
    let active = true
    listOwnerHistory({ customerId: ownerCustomerId, pageSize: 5 })
      .then((page) => {
        if (active) setOwnerHistory(page)
      })
      .catch(() => {
        if (active) setOwnerHistory(null)
      })
    return () => {
      active = false
    }
  }, [ownerCustomerId, ownerCustomerName])

  useEffect(() => {
    if (!customer || !canAudit) {
      return
    }
    let active = true
    setActivityLoading(true)
    listAuditEvents({ pageSize: 200 })
      .then((page) => {
        if (!active) return
        const customerId = customer.id
        setActivity(
          page.items.filter(
            (event) =>
              event.entity?.id === customerId ||
              event.metadata.customer_id === customerId,
          ),
        )
      })
      .catch(() => {
        if (active) setActivity([])
      })
      .finally(() => {
        if (active) setActivityLoading(false)
      })
    return () => {
      active = false
    }
  }, [customer, canAudit])

  async function handleUpdate(payload: CustomerCreatePayload) {
    if (!customer) return
    setBusy(true)
    setError(null)
    try {
      const updated = await updateCustomer(customer.id, payload)
      setCustomer(updated)
      setEditing(false)
      setFormDirty(false)
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر حفظ العميل.'))
    } finally {
      setBusy(false)
    }
  }

  async function closeEditing() {
    if (formDirty) {
      const ok = await confirm({
        title: 'إغلاق التعديل',
        description: 'ستُفقد التغييرات غير المحفوظة. هل تريد الإغلاق؟',
        confirmLabel: 'إغلاق بلا حفظ',
        destructive: true,
      })
      if (!ok) return
    }
    setEditing(false)
    setFormDirty(false)
  }

  async function handleOwnerChange(event: FormEvent) {
    event.preventDefault()
    if (!customer) return
    setOwnerBusy(true)
    setOwnerError(null)
    try {
      const updated = await changeOwner(customer.id, ownerName.trim())
      setCustomer(updated)
      setOwnerOpen(false)
      setOwnerName('')
      toast(OWNERS.saved)
    } catch (caught) {
      setOwnerError(errorMessage(caught, 'تعذر تغيير المالك.'))
    } finally {
      setOwnerBusy(false)
    }
  }

  async function handleDelete() {
    if (!customer) return
    const ok = await confirm({
      title: 'حذف العميل',
      description: `حذف ${customer.full_name} (${customer.raw_house_number})؟ ستُحذف أيضاً كل المستندات المرتبطة بهذا العميل. لا يمكن التراجع عن هذا الإجراء.`,
      confirmLabel: 'حذف العميل',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      await deleteCustomer(customer.id)
      navigate(backTo)
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر حذف العميل.'))
      setBusy(false)
    }
  }

  if (error && !customer) {
    return (
      <Card className="p-5">
        <p
          role="alert"
          className="rounded-[10px] border border-v2-danger/20 bg-v2-danger/10 p-3 text-sm font-medium text-v2-danger"
        >
          {error}
        </p>
        <Link
          className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-v2-action"
          to={backTo}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          العودة إلى العملاء
        </Link>
      </Card>
    )
  }

  if (!customer) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-10 w-64 rounded-lg" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Link
        className="inline-flex items-center gap-1 text-sm font-semibold text-v2-ink-2 hover:text-v2-action"
        to={backTo}
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
        العودة إلى العملاء
      </Link>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <Avatar name={customer.full_name} size="lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-2xl font-bold text-v2-ink">{customer.full_name}</h1>
                <Badge tone="navy" className="font-mono">
                  <HouseNumber value={customer.canonical_house_number} />
                </Badge>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-v2-ink-2">
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {FIELDS.block}: {customer.block ?? '—'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {FIELDS.housing}: <HouseNumber value={customer.canonical_house_number} />
                </span>
                {customer.phone ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {FIELDS.phone}: <span dir="ltr">{customer.phone}</span>
                  </span>
                ) : null}
                {customer.location ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    {FIELDS.location}: {customer.location}
                  </span>
                ) : null}
                {customer.latitude != null && customer.longitude != null ? (
                  <MapLink
                    latitude={customer.latitude}
                    longitude={customer.longitude}
                    className="inline-flex items-center gap-1.5 text-v2-action hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    الإحداثيات: <span dir="ltr">{formatCoordinates(customer.latitude, customer.longitude)}</span>
                  </MapLink>
                ) : null}
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  آخر تحديث: {formatDateTime(customer.updated_at)}
                </span>
              </div>
              {customer.notes ? (
                <p className="mt-3 max-w-2xl whitespace-pre-wrap text-sm text-v2-ink-2">
                  {customer.notes}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {customer.latitude != null && customer.longitude != null ? (
              <MapLink
                latitude={customer.latitude}
                longitude={customer.longitude}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-[10px] border border-v2-line bg-v2-card px-3 text-xs font-semibold text-v2-ink transition duration-150 hover:bg-v2-muted"
              >
                <MapPin className="h-4 w-4" aria-hidden="true" />
                فتح الموقع
              </MapLink>
            ) : null}
            {can('customers.edit') ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (editing) {
                      void closeEditing()
                    } else {
                      setEditing(true)
                    }
                  }}
                >
                  {editing ? (
                    <X className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  )}
                  {editing ? 'إغلاق التعديل' : 'تعديل'}
                </Button>
                {customer.full_name.trim() !== UNKNOWN_OWNER_NAME ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setOwnerName(customer.full_name)
                      setOwnerError(null)
                      setOwnerOpen(true)
                    }}
                  >
                    <UserCog className="h-4 w-4" aria-hidden="true" />
                    {OWNERS.changeOwner}
                  </Button>
                ) : null}
              </>
            ) : null}
            {canMerge ? (
              <Button variant="secondary" size="sm" onClick={() => setMergeOpen(true)}>
                <GitMerge className="h-4 w-4" aria-hidden="true" />
                دمج عميل
              </Button>
            ) : null}
            {can('customers.delete') ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={busy}
                className="text-v2-danger hover:bg-v2-danger/10"
                onClick={() => void handleDelete()}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                حذف
              </Button>
            ) : null}
          </div>
        </div>
      </Card>

      {error ? (
        <p role="alert" className="rounded-[10px] border border-v2-danger/20 bg-v2-danger/10 p-3 text-sm font-medium text-v2-danger">
          {error}
        </p>
      ) : null}

      {editing ? (
        <CustomerForm
          initial={customer}
          busy={busy}
          error={error}
          onSubmit={handleUpdate}
          onDirtyChange={setFormDirty}
          onCancel={() => void closeEditing()}
        />
      ) : null}

      {ownerOpen ? (
        <Card className="p-5">
          <form onSubmit={(event) => void handleOwnerChange(event)} className="space-y-4">
            <h2 className="font-serif text-xl font-bold text-v2-ink">
              {OWNERS.changeOwner}
            </h2>
            <Field label={OWNERS.newOwnerLabel} htmlFor="owner-name">
              <input
                id="owner-name"
                value={ownerName}
                onChange={(event) => setOwnerName(event.target.value)}
                required
                maxLength={255}
                className={inputClass}
                autoComplete="off"
              />
            </Field>
            {ownerError ? (
              <p
                role="alert"
                className="rounded-[10px] border border-v2-danger/20 bg-v2-danger/10 p-3 text-sm font-medium text-v2-danger"
              >
                {ownerError}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                disabled={
                  ownerBusy ||
                  !ownerName.trim() ||
                  ownerName.trim() === customer.full_name
                }
              >
                {ownerBusy ? 'جارٍ الحفظ...' : 'حفظ المالك'}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setOwnerOpen(false)}>
                إلغاء
              </Button>
            </div>
            <p className="text-[11px] text-v2-ink-3">
              يُحفظ المالك السابق في سجل الملاك، ويمكن استعادته من تبويب الملاك.
            </p>
          </form>
        </Card>
      ) : null}

      <div className="space-y-3">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              ariaLabel="أقسام السجل"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'overview', label: 'نظرة عامة' },
                { value: 'documents', label: 'المستندات' },
                { value: 'activity', label: 'النشاط' },
              ]}
            />
            {tab === 'documents' && canViewDocs ? (
              <span className="text-[11px] text-v2-ink-3">
                معاينة، تنزيل، دمج، ورفع مع تقدّم لكل ملف.
              </span>
            ) : null}
          </div>

      {tab === 'overview' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="font-serif text-lg font-bold text-v2-ink">بيانات السجل</h2>
            <div className="mt-2">
              <InfoRow label="تاريخ الإضافة" value={formatDate(customer.created_at)} />
              <InfoRow label="آخر تحديث" value={formatDateTime(customer.updated_at)} />
            </div>
            {ownerHistory && ownerHistory.total > 0 ? (
              <div className="mt-3 rounded-lg border border-v2-line bg-v2-muted/40 p-3">
                <p className="text-xs font-semibold text-v2-ink">تم تغيير المالك</p>
                {ownerHistory.items[0] ? (
                  <p className="mt-1 text-xs text-v2-ink-2">
                    من {ownerHistory.items[0].previous_name ?? '—'} إلى{' '}
                    {ownerHistory.items[0].owner_name} ·{' '}
                    {formatDateTime(ownerHistory.items[0].changed_at)}
                  </p>
                ) : null}
                <p className="mt-1 text-[11px] text-v2-ink-3">
                  {formatNumber(ownerHistory.total)} تغيير
                </p>
                <Link
                  to={`/owners?q=${encodeURIComponent(customer.canonical_house_number)}`}
                  className="mt-2 inline-flex text-xs font-semibold text-v2-action hover:underline"
                >
                  عرض سجل الملاك
                </Link>
              </div>
            ) : null}
          </Card>

          <Card className="p-4">
            <h2 className="font-serif text-lg font-bold text-v2-ink">ملاحظات</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-v2-ink-2">
              {customer.notes ?? 'لا توجد ملاحظات.'}
            </p>
            {Object.keys(customer.extra_fields ?? {}).length > 0 ? (
              <div className="mt-4 border-t border-v2-line pt-3">
                <h3 className="text-xs font-semibold text-v2-ink-3">حقول إضافية</h3>
                <div className="mt-2 space-y-1">
                  {Object.entries(customer.extra_fields).map(([key, value]) => (
                    <InfoRow key={key} label={key} value={String(value)} />
                  ))}
                </div>
              </div>
            ) : null}
          </Card>

        </div>
      ) : null}

      {tab === 'documents' ? (
        <Card className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-bold text-v2-ink">المستندات</h2>
              <p className="text-xs text-v2-ink-3">معاينة، تنزيل، دمج، ورفع مع تقدّم لكل ملف.</p>
            </div>
            {canUpload ? (
              <Button variant="secondary" size="sm" onClick={() => setScanOpen(true)}>
                <ScanLine className="h-4 w-4" aria-hidden="true" />
                مسح بالهاتف
              </Button>
            ) : null}
          </div>

          {canViewDocs ? (
            <>
              <AttachmentList
                customerId={customer.id}
                canDelete={can('attachments.delete')}
                refreshKey={refreshKey}
                onChanged={() => setRefreshKey((current) => current + 1)}
              />
              {canUpload ? (
                <UploadDropzone
                  customerId={customer.id}
                  onUploaded={() => setRefreshKey((current) => current + 1)}
                />
              ) : null}
            </>
          ) : (
            <p className="mt-3 text-sm text-v2-ink-2">لا تملك صلاحية عرض مستندات هذا العميل.</p>
          )}
        </Card>
      ) : null}

      {tab === 'activity' ? (
        <Card className="p-4 sm:p-5">
          <h2 className="font-serif text-xl font-bold text-v2-ink">النشاط</h2>
          {!canAudit ? (
            <p className="mt-3 text-sm text-v2-ink-2">
              عرض سجل النشاط متاح للمدير فقط.
            </p>
          ) : activityLoading ? (
            <div className="mt-3 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-64" />
              <Skeleton className="h-4 w-40" />
            </div>
          ) : activity && activity.length > 0 ? (
            <ol className="mt-3 space-y-3">
              {activity.map((event) => (
                <li key={event.id} className="flex items-start gap-3">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-v2-action/10 text-v2-action">
                    <History className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-v2-ink">
                      {auditActionLabel(event.action)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-v2-ink-3">
                      {auditActorLabel(event.actor)} · {formatDateTime(event.occurred_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState
              icon={History}
              title="لا يوجد نشاط لهذا العميل."
              description="ستظهر هنا عمليات الإضافة والتعديل ورفع المستندات."
            />
          )}
        </Card>
      ) : null}
        </div>

      </div>

      {scanOpen ? (
        <Suspense fallback={null}>
          <ScannerModal
            customerId={customer.id}
            onClose={() => setScanOpen(false)}
            onSaved={() => setRefreshKey((current) => current + 1)}
          />
        </Suspense>
      ) : null}

      {CUSTOMER_MERGING_ENABLED ? (
        <CustomerMergeDialog
          target={customer}
          open={mergeOpen}
          onClose={() => setMergeOpen(false)}
          onMerged={(result) => {
            setCustomer(result.target)
            setRefreshKey((current) => current + 1)
          }}
          initialSourceId={mergeSource}
        />
      ) : null}
    </div>
  )
}
