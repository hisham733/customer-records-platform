import { Search } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import BlockCombobox from '../components/BlockCombobox'
import HouseNumber from '../components/HouseNumber'
import { inputClass } from '../components/ui/Field'
import { useCan } from '../lib/auth'
import {
  changeOwner,
  listOwnerRegister,
  type OwnerRegisterItem,
  type OwnerRegisterOwner,
  type OwnerRegisterPage,
} from '../lib/customers'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { formatDateTime, formatNumber } from '../lib/format'
import { useOwnerSearch } from '../lib/searchSync'
import { OWNERS, pageLabel } from '../lib/strings'
import { useDebouncedValue } from '../lib/useDebouncedValue'
import { Badge, Button, Card, EmptyState, Skeleton } from '../v2/kit'

const EMPTY: OwnerRegisterPage = { items: [], page: 1, page_size: 20, total: 0, pages: 0 }

export default function OwnersPage() {
  const can = useCan()
  const { confirm, toast } = useDialog()
  const location = useLocation()
  const {
    name: query,
    block: blockFilter,
    page,
    size: pageSize,
    updateName,
    updateBlock,
    setPage,
    setSize,
  } = useOwnerSearch()
  const debouncedQuery = useDebouncedValue(query.trim(), 250)
  const debouncedBlock = useDebouncedValue(blockFilter.trim(), 250)
  const [data, setData] = useState<OwnerRegisterPage>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const canEdit = can('customers.edit')

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      try {
        const result = await listOwnerRegister({
          q: debouncedQuery,
          block: debouncedBlock,
          page,
          pageSize,
          signal,
        })
        setData(result)
        setError(null)
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === 'AbortError') return
        setError(errorMessage(caught, 'تعذر تحميل سجل الملاك.'))
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [debouncedQuery, debouncedBlock, page, pageSize],
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  async function activate(item: OwnerRegisterItem, owner: OwnerRegisterOwner) {
    if (owner.is_current) return
    const ok = await confirm({
      title: OWNERS.restoreTitle,
      description: `تعيين «${owner.name}» مالكاً لرقم المنزل ${item.house_number}؟ سيُسجَّل التغيير في السجل.`,
      confirmLabel: OWNERS.restore,
    })
    if (!ok) return
    const key = `${item.customer_id}:${owner.name}`
    setBusyKey(key)
    setError(null)
    try {
      await changeOwner(item.customer_id, owner.name)
      toast(OWNERS.saved)
      await load()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تعيين المالك.'))
    } finally {
      setBusyKey(null)
    }
  }

  function ownerChips(item: OwnerRegisterItem) {
    return (
      <div className="flex flex-wrap items-center gap-1">
        {item.owners.map((owner) =>
          owner.is_current ? (
            <Badge key={owner.name} tone="success">
              {owner.name}
            </Badge>
          ) : canEdit ? (
            <Button
              key={owner.name}
              variant="secondary"
              size="sm"
              disabled={busyKey === `${item.customer_id}:${owner.name}`}
              onClick={() => void activate(item, owner)}
            >
              {owner.name}
            </Button>
          ) : (
            <Badge key={owner.name} tone="neutral">
              {owner.name}
            </Badge>
          ),
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">{OWNERS.title}</h1>
        <p className="text-sm text-v2-ink-2">{OWNERS.subtitle}</p>
      </header>

      <div className="grid max-w-2xl gap-2 sm:grid-cols-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-v2-ink-3"
            aria-hidden="true"
          />
          <input
            value={query}
            onChange={(event) => updateName(event.target.value)}
            placeholder={OWNERS.searchPlaceholder}
            aria-label={OWNERS.searchPlaceholder}
            className={`${inputClass} ps-9`}
          />
        </div>
        <BlockCombobox
          value={blockFilter}
          onChange={(value) => updateBlock(value)}
          placeholder="تصفية بالبلوك"
          ariaLabel="تصفية بالبلوك"
        />
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-[10px] border border-v2-danger/20 bg-v2-danger/10 p-3 text-sm font-medium text-v2-danger"
        >
          {error}
        </p>
      ) : null}

      {loading && data.items.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-14 rounded-xl" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Search}
          title={OWNERS.empty}
          description="غيّر البحث أو بدّل مالكاً من صفحة العميل ليظهر هنا."
        />
      ) : (
        <>
          <Card className="hidden overflow-hidden sm:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-sm">
                <thead className="bg-v2-card/95">
                  <tr className="border-b border-v2-line text-[11px] text-v2-ink-3">
                    <th className="px-4 py-2.5 text-start font-semibold">رقم المنزل</th>
                    <th className="px-4 py-2.5 text-start font-semibold">البلوك</th>
                    <th className="px-4 py-2.5 text-start font-semibold">المالك الحالي</th>
                    <th className="px-4 py-2.5 text-start font-semibold">{OWNERS.allOwners}</th>
                    <th className="px-4 py-2.5 text-end font-semibold">{OWNERS.changes}</th>
                    <th className="px-4 py-2.5 text-start font-semibold">{OWNERS.lastChange}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.customer_id} className="border-b border-v2-line/70 last:border-0">
                      <td className="px-4 py-3 text-start font-mono text-sm font-semibold">
                        <Link
                          className="text-v2-action hover:underline"
                          to={`/customers/${item.customer_id}`}
                          state={{ from: location.pathname + location.search }}
                        >
                          <HouseNumber value={item.house_number} />
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-v2-ink-2">{item.block ?? '—'}</td>
                      <td className="px-4 py-3 font-medium text-v2-ink">{item.current_owner}</td>
                      <td className="px-4 py-3">{ownerChips(item)}</td>
                      <td className="px-4 py-3 text-end tabular-nums text-v2-ink-2">
                        {formatNumber(item.changes)}
                      </td>
                      <td className="px-4 py-3 text-xs text-v2-ink-3">
                        {item.last_changed_at ? formatDateTime(item.last_changed_at) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="space-y-2 sm:hidden">
            {data.items.map((item) => (
              <Card key={item.customer_id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-semibold text-v2-ink">
                      <HouseNumber value={item.house_number} />
                    </p>
                    <p className="text-[11px] text-v2-ink-3">{item.block ?? '—'}</p>
                  </div>
                  <span className="text-[11px] text-v2-ink-3">
                    {OWNERS.changes}: {formatNumber(item.changes)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-v2-ink">
                  {OWNERS.current}: <span className="font-semibold">{item.current_owner}</span>
                </p>
                <div className="mt-2">{ownerChips(item)}</div>
                <p className="mt-2 text-[11px] text-v2-ink-3">
                  {OWNERS.lastChange}:{' '}
                  {item.last_changed_at ? formatDateTime(item.last_changed_at) : '—'}
                </p>
              </Card>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-v2-ink-3">
            <span>
              {pageLabel(data.page, Math.max(data.pages, 1))} · {formatNumber(data.total)} سجل
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                لكل صفحة
                <select
                  value={pageSize}
                  onChange={(event) => setSize(Number(event.target.value))}
                  className="rounded-lg border border-v2-line bg-v2-card px-2 py-1 text-xs text-v2-ink-2"
                >
                  <option value={20}>20</option>
                  <option value={100}>100</option>
                  <option value={500}>500</option>
                </select>
              </label>
              <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => setPage(page - 1)}
              >
                السابق
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={data.page >= data.pages}
                onClick={() => setPage(page + 1)}
              >
                التالي
              </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
