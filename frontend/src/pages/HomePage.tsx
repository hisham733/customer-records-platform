import {
  AlertTriangle,
  ChevronLeft,
  Clock,
  History,
  ListChecks,
  RefreshCw,
  Table2,
  UserCog,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import CustomerForm from '../components/CustomerForm'
import PwaUpdateBanner from '../components/PwaUpdateBanner'
import HouseNumber from '../components/HouseNumber'
import Sheet from '../components/ui/Sheet'
import { auditActionLabel, auditActorLabel, type AuditEvent } from '../lib/audit'
import { useAuth, useCan } from '../lib/auth'
import {
  createCustomer,
  type CustomerCreatePayload,
  type OwnerHistoryItem,
} from '../lib/customers'
import {
  getCachedDashboard,
  loadDashboard,
  type DashboardData,
} from '../lib/dashboard'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { formatDateTime, formatNumber, formatRelativeTime } from '../lib/format'
import { DASHBOARD } from '../lib/strings'
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../v2/kit'

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function customerIdFor(event: AuditEvent): string | null {
  if (event.entity?.type === 'customer' && event.entity.id) {
    return event.entity.id
  }
  const customerId = event.metadata?.customer_id
  return typeof customerId === 'string' ? customerId : null
}

function SectionHeading({
  id,
  title,
  description,
  action,
}: {
  id: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 id={id} className="font-serif text-xl font-bold text-v2-ink">
          {title}
        </h2>
        {description ? <p className="text-xs text-v2-ink-3">{description}</p> : null}
      </div>
      {action}
    </div>
  )
}

function QuickTask({
  icon: Icon,
  label,
  hint,
  tone,
  to,
  onClick,
}: {
  icon: LucideIcon
  label: string
  hint: string
  tone: 'green' | 'navy' | 'brass'
  to?: string
  onClick?: () => void
}) {
  const tones = {
    green: 'bg-v2-green-soft text-v2-green',
    navy: 'bg-v2-action/10 text-v2-action',
    brass: 'bg-v2-brass/10 text-v2-brass',
  }[tone]

  const content = (
    <>
      <span className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] ${tones}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-v2-ink">{label}</span>
        <span className="mt-0.5 block text-[11px] text-v2-ink-3">{hint}</span>
      </span>
    </>
  )

  const className =
    'group flex min-h-[76px] w-full items-center gap-3 rounded-xl border border-v2-line bg-v2-card p-4 text-start shadow-v2-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-v2-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-v2-action/40'

  if (to) {
    return (
      <Link to={to} className={className}>
        {content}
      </Link>
    )
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  )
}

function SectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Card className="flex h-full flex-col items-start gap-3 p-4">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-v2-warning/10 text-v2-warning">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
      </span>
      <p role="alert" className="text-sm text-v2-ink-2">
        {message}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        {DASHBOARD.retry}
      </Button>
    </Card>
  )
}

function CardSkeleton({ lines = 2 }: { lines?: number }) {
  return (
    <Card className="p-4" aria-hidden="true">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-8 w-20" />
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton key={index} className="mt-2 h-3 w-full" />
      ))}
    </Card>
  )
}

function ActivityDetails({ event }: { event: AuditEvent }) {
  const metadata = event.metadata ?? {}
  const rows: { label: string; value: string }[] = []
  const push = (label: string, value: string) => {
    if (value.trim()) rows.push({ label, value })
  }

  push(DASHBOARD.houseNumber, text(metadata.house_number))
  push(DASHBOARD.customer, text(metadata.full_name))

  if (event.action === 'customer.owner_changed') {
    push(DASHBOARD.previousOwner, text(metadata.previous_owner) || '—')
    push(DASHBOARD.newOwner, text(metadata.new_owner) || '—')
  }
  if (event.action === 'customer.merged') {
    push('من رقم المنزل', text(metadata.source_house_number))
    push('إلى رقم المنزل', text(metadata.target_house_number))
  }
  if (event.action.startsWith('attachment.') || event.action.startsWith('import.')) {
    push('الملف', text(metadata.filename))
  }
  if (metadata.total_rows !== undefined) {
    push('الصفوف', formatNumber(Number(metadata.total_rows)))
  }
  if (metadata.issues_count !== undefined) {
    push('الملاحظات', formatNumber(Number(metadata.issues_count)))
  }

  return (
    <dl className="space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <dt className="text-xs font-semibold text-v2-ink-3">{DASHBOARD.operation}</dt>
        <dd className="text-sm font-medium text-v2-ink">{auditActionLabel(event.action)}</dd>
      </div>
      <div className="flex items-start justify-between gap-3">
        <dt className="text-xs font-semibold text-v2-ink-3">{DASHBOARD.user}</dt>
        <dd className="text-sm text-v2-ink">{auditActorLabel(event.actor)}</dd>
      </div>
      <div className="flex items-start justify-between gap-3">
        <dt className="text-xs font-semibold text-v2-ink-3">{DASHBOARD.dateTime}</dt>
        <dd className="text-sm text-v2-ink">{formatDateTime(event.occurred_at)}</dd>
      </div>
      {rows.map((row, index) => (
        <div key={`${row.label}-${index}`} className="flex items-start justify-between gap-3">
          <dt className="text-xs font-semibold text-v2-ink-3">{row.label}</dt>
          <dd className="max-w-[60%] break-words text-end text-sm text-v2-ink">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function OwnershipRow({ item }: { item: OwnerHistoryItem }) {
  return (
    <li className="border-t border-v2-line py-2 first:border-t-0 first:pt-0">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 font-mono text-xs font-semibold text-v2-ink">
          <HouseNumber value={item.house_number} />
          {item.block ? <span className="ms-1 font-sans text-[11px] text-v2-ink-3">· {item.block}</span> : null}
        </span>
        <span className="shrink-0 text-[11px] text-v2-ink-3">{formatRelativeTime(item.changed_at)}</span>
      </div>
      <p className="mt-0.5 truncate text-xs text-v2-ink-2">
        من {item.previous_name ?? '—'} إلى <span className="font-semibold text-v2-ink">{item.owner_name}</span>
      </p>
    </li>
  )
}

export default function HomePage() {
  const { user } = useAuth()
  const can = useCan()
  const navigate = useNavigate()
  const { toast } = useDialog()
  const canViewCustomers = can('customers.view')
  const canCreateCustomers = can('customers.create')
  const isAdmin = user?.role === 'admin'
  const cacheKey = useMemo(
    () => (user ? `${user.id}:${user.role}:${[...user.permissions].sort().join(',')}` : 'anonymous'),
    [user],
  )

  const [data, setData] = useState<DashboardData | null>(() => getCachedDashboard(cacheKey))
  const [loading, setLoading] = useState(() => getCachedDashboard(cacheKey) === null)
  const [fatalError, setFatalError] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [addBusy, setAddBusy] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [activity, setActivity] = useState<AuditEvent | null>(null)
  const requestId = useRef(0)

  useEffect(() => {
    const cached = getCachedDashboard(cacheKey)
    if (cached) {
      setData(cached)
      setLoading(false)
      return
    }

    let active = true
    const id = ++requestId.current
    setLoading(true)
    setFatalError(null)
    loadDashboard({ key: cacheKey, canViewCustomers, isAdmin })
      .then((result) => {
        if (active && requestId.current === id) {
          setData(result)
        }
      })
      .catch((caught) => {
        if (active && requestId.current === id) {
          setFatalError(errorMessage(caught, DASHBOARD.loadError))
        }
      })
      .finally(() => {
        if (active && requestId.current === id) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [cacheKey, canViewCustomers, isAdmin])

  const refresh = useCallback(async () => {
    setFatalError(null)
    try {
      const result = await loadDashboard({
        key: cacheKey,
        canViewCustomers,
        isAdmin,
        force: true,
      })
      setData(result)
    } catch (caught) {
      setFatalError(errorMessage(caught, DASHBOARD.loadError))
    } finally {
      setLoading(false)
    }
  }, [cacheKey, canViewCustomers, isAdmin])

  const keepFresh = useCallback(async () => {
    try {
      const result = await loadDashboard({ key: cacheKey, canViewCustomers, isAdmin })
      setData(result)
    } catch {
      // The visible sections keep their own error/retry state.
    }
  }, [cacheKey, canViewCustomers, isAdmin])

  async function handleCreate(payload: CustomerCreatePayload) {
    setAddBusy(true)
    setAddError(null)
    try {
      const created = await createCustomer(payload)
      setAddOpen(false)
      toast(`تم حفظ العميل ${created.full_name}.`)
      await keepFresh()
    } catch (caught) {
      setAddError(errorMessage(caught, 'تعذر حفظ العميل. حاول مرة أخرى.'))
    } finally {
      setAddBusy(false)
    }
  }

  const overview = data?.overview ?? null
  const ownerHistory = data?.ownerHistory ?? null
  const dataQuality = data?.dataQuality ?? null
  const overviewError = data?.errors.overview ?? null
  const ownerError = data?.errors.ownerHistory ?? null
  const qualityError = data?.errors.dataQuality ?? null
  const activityItems = (overview?.activity ?? []).slice(0, 5)

  const quickCards: ReactNode[] = []
  if (canCreateCustomers) {
    quickCards.push(
      <QuickTask
        key="add"
        icon={UserPlus}
        label={DASHBOARD.addCustomer}
        hint={DASHBOARD.addCustomerHint}
        tone="navy"
        onClick={() => {
          setAddError(null)
          setAddOpen(true)
        }}
      />,
    )
  }
  if (canViewCustomers) {
    quickCards.push(
      <QuickTask
        key="all-customers"
        icon={Users}
        label={DASHBOARD.viewAllCustomers}
        hint={DASHBOARD.viewAllCustomersHint}
        tone="green"
        to="/customers"
      />,
      <QuickTask
        key="table"
        icon={Table2}
        label={DASHBOARD.customerTable}
        hint={DASHBOARD.customerTableHint}
        tone="brass"
        to="/table"
      />,
    )
  }

  const showingSkeletons = loading && !data

  return (
    <div className="space-y-7">
      <div>
        <PageHeader
          title={DASHBOARD.title}
          overline={DASHBOARD.overline}
          size="lg"
          description={DASHBOARD.description}
        />
        {data?.updatedAt ? (
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-v2-ink-3">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {DASHBOARD.lastUpdated}: {formatDateTime(new Date(data.updatedAt).toISOString())}
          </p>
        ) : null}
      </div>

      {fatalError ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-v2-warning/30 bg-v2-warning/5 p-4">
          <p role="alert" className="text-sm text-v2-ink-2">
            {fatalError}
          </p>
          <Button variant="secondary" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {DASHBOARD.retry}
          </Button>
        </Card>
      ) : null}

      {quickCards.length > 0 ? (
        <section aria-labelledby="quick-tasks-heading" className="space-y-3">
          <SectionHeading id="quick-tasks-heading" title={DASHBOARD.quickTasks} />
          <div className="grid gap-3 sm:grid-cols-3">{quickCards}</div>
        </section>
      ) : null}

      {canViewCustomers || isAdmin ? (
        <section aria-labelledby="monitoring-heading" className="space-y-3">
          <SectionHeading id="monitoring-heading" title={DASHBOARD.monitoring} />
          <div className="grid gap-3 md:grid-cols-3">
            {canViewCustomers ? (
              showingSkeletons ? (
                <CardSkeleton lines={1} />
              ) : overviewError || !overview ? (
                <SectionError message={overviewError ?? DASHBOARD.loadError} onRetry={() => void refresh()} />
              ) : (
                <Link to="/customers" className="block min-w-0">
                  <Card interactive className="flex h-full flex-col p-4">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-v2-action/10 text-v2-action">
                      <Users className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <p className="mt-3 text-xs font-semibold text-v2-ink-3">{DASHBOARD.totalCustomers}</p>
                    <p className="mt-1 text-3xl font-semibold tabular-nums text-v2-ink">
                      {formatNumber(overview.customers_total)}
                    </p>
                    <p className="mt-1 text-xs text-v2-ink-2">{DASHBOARD.totalCustomersHint}</p>
                  </Card>
                </Link>
              )
            ) : null}

            {isAdmin ? (
              showingSkeletons ? (
                <CardSkeleton lines={2} />
              ) : qualityError || !dataQuality ? (
                <SectionError message={qualityError ?? DASHBOARD.loadError} onRetry={() => void refresh()} />
              ) : (
                <Link to="/data-quality" className="block min-w-0">
                  <Card interactive className="flex h-full flex-col p-4">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-v2-brass/10 text-v2-brass">
                      <ListChecks className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <p className="mt-3 text-xs font-semibold text-v2-ink-3">{DASHBOARD.dataQuality}</p>
                    <p className="mt-1 text-3xl font-semibold tabular-nums text-v2-ink">
                      {formatNumber(dataQuality.duplicate_groups)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-v2-ink-3">{DASHBOARD.duplicateGroups}</p>
                    <p className="mt-1 text-xs text-v2-ink-2">
                      {formatNumber(dataQuality.missing_block_customers)} {DASHBOARD.missingBlock} ·{' '}
                      {formatNumber(dataQuality.invalid_house_customers)} {DASHBOARD.invalidHouse}
                    </p>
                  </Card>
                </Link>
              )
            ) : null}

            {canViewCustomers ? (
              showingSkeletons ? (
                <CardSkeleton lines={3} />
              ) : ownerError || !ownerHistory ? (
                <SectionError message={ownerError ?? DASHBOARD.loadError} onRetry={() => void refresh()} />
              ) : (
                <Link to="/owners" className="block min-w-0">
                  <Card interactive className="flex h-full flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-v2-green-soft text-v2-green">
                        <UserCog className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <Badge tone="neutral">{formatNumber(ownerHistory.total)}</Badge>
                    </div>
                    <p className="mt-3 text-xs font-semibold text-v2-ink-3">
                      {DASHBOARD.ownershipChanges}
                    </p>
                    <p className="mt-0.5 text-[11px] text-v2-ink-3">{DASHBOARD.ownershipHint}</p>
                    {ownerHistory.items.length === 0 ? (
                      <p className="mt-3 rounded-lg border border-dashed border-v2-line p-3 text-xs text-v2-ink-3">
                        {DASHBOARD.ownershipEmpty}
                      </p>
                    ) : (
                      <ul className="mt-2 min-w-0">
                        {ownerHistory.items.slice(0, 3).map((item) => (
                          <OwnershipRow key={item.id} item={item} />
                        ))}
                      </ul>
                    )}
                    <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-semibold text-v2-action">
                      {DASHBOARD.ownershipLink}
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Card>
                </Link>
              )
            ) : null}
          </div>
        </section>
      ) : null}

      {isAdmin ? (
        <section aria-labelledby="activity-heading" className="space-y-3">
          <SectionHeading
            id="activity-heading"
            title={DASHBOARD.recentActivity}
            action={
              <Button variant="ghost" size="sm" onClick={() => navigate('/activity')}>
                <History className="h-4 w-4" aria-hidden="true" />
                {DASHBOARD.viewAllActivity}
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
            }
          />

          {showingSkeletons ? (
            <Card className="space-y-3 p-4" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="flex items-start gap-3">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="min-w-0 flex-1">
                    <Skeleton className="h-3 w-36" />
                    <Skeleton className="mt-2 h-3 w-24" />
                  </div>
                </div>
              ))}
            </Card>
          ) : overviewError || !overview ? (
            <SectionError message={overviewError ?? DASHBOARD.loadError} onRetry={() => void refresh()} />
          ) : activityItems.length === 0 ? (
            <EmptyState
              icon={History}
              title={DASHBOARD.activityEmpty}
              description="ستظهر هنا العمليات التي يقوم بها المستخدمون."
            />
          ) : (
            <Card className="divide-y divide-v2-line p-2">
              {activityItems.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => setActivity(event)}
                  className="flex w-full items-start gap-3 rounded-lg p-3 text-start transition duration-150 hover:bg-v2-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-v2-action/40"
                >
                  <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-v2-action/10 text-v2-action">
                    <History className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-v2-ink">
                      {auditActionLabel(event.action)}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-v2-ink-3">
                      {auditActorLabel(event.actor)} · {formatRelativeTime(event.occurred_at)}
                    </span>
                  </span>
                  <ChevronLeft className="mt-1 h-4 w-4 shrink-0 text-v2-ink-3" aria-hidden="true" />
                </button>
              ))}
            </Card>
          )}
        </section>
      ) : null}

      <Sheet
        open={addOpen}
        onOpenChange={(open) => {
          if (!open && !addBusy) {
            setAddOpen(false)
          }
        }}
        title={DASHBOARD.addCustomer}
        className="sm:max-w-2xl"
      >
        <CustomerForm
          embedded
          initial={null}
          busy={addBusy}
          error={addError}
          onSubmit={handleCreate}
          onCancel={() => {
            if (!addBusy) {
              setAddOpen(false)
            }
          }}
        />
      </Sheet>

      <PwaUpdateBanner />

      <Sheet
        open={activity !== null}
        onOpenChange={(open) => {
          if (!open) {
            setActivity(null)
          }
        }}
        title={DASHBOARD.activityDetails}
        description={activity ? auditActionLabel(activity.action) : undefined}
      >
        {activity ? (
          <div className="space-y-4">
            <ActivityDetails event={activity} />
            {canViewCustomers && customerIdFor(activity) ? (
              <Button
                fullWidth
                onClick={() => {
                  const customerId = customerIdFor(activity)
                  if (customerId) {
                    setActivity(null)
                    navigate(`/customers/${customerId}`)
                  }
                }}
              >
                {DASHBOARD.viewCustomer}
              </Button>
            ) : null}
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}
