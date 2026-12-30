import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import BlockCombobox from '../components/BlockCombobox'
import HouseNumber from '../components/HouseNumber'
import Button from '../components/ui/Button'
import { inputClass } from '../components/ui/Field'
import { fetchCustomersTable, type CustomerTableData } from '../lib/customers'
import { errorMessage } from '../lib/errorMessages'
import { formatNumber } from '../lib/format'
import { useCustomerSearch } from '../lib/searchSync'
import { COMMON, FIELDS, TABLE_VIEW, pageLabel } from '../lib/strings'
import { useDebouncedValue } from '../lib/useDebouncedValue'
import { Card, EmptyState, Skeleton } from '../v2/kit'

export default function CustomersTablePage() {
  const location = useLocation()
  const {
    filters,
    page,
    size: pageSize,
    setFilter,
    clearFilters,
    setPage,
    setSize,
  } = useCustomerSearch()
  const { name: nameFilter, block: blockFilter, house: houseFilter } = filters
  const { location: locationFilter, phone: phoneFilter } = filters
  const debouncedName = useDebouncedValue(nameFilter.trim(), 250)
  const debouncedBlock = useDebouncedValue(blockFilter.trim(), 250)
  const debouncedHouse = useDebouncedValue(houseFilter.trim(), 250)
  const debouncedLocation = useDebouncedValue(locationFilter.trim(), 250)
  const debouncedPhone = useDebouncedValue(phoneFilter.trim(), 250)
  const [data, setData] = useState<CustomerTableData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    fetchCustomersTable({
      name: debouncedName,
      block: debouncedBlock,
      house: debouncedHouse,
      location: debouncedLocation,
      phone: debouncedPhone,
      page,
      pageSize,
      signal: controller.signal,
    })
      .then((result) => {
        setData(result)
        setError(null)
      })
      .catch((caught) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') return
        setError(errorMessage(caught, 'تعذر تحميل الجدول.'))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [debouncedName, debouncedBlock, debouncedHouse, debouncedLocation, debouncedPhone, page, pageSize])

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">{TABLE_VIEW.title}</h1>
        <p className="text-sm text-v2-ink-2">{TABLE_VIEW.subtitle}</p>
      </header>

      <div className="space-y-2">
        <input
          value={nameFilter}
          onChange={(event) => setFilter('name', event.target.value)}
          placeholder={FIELDS.name}
          aria-label={`${TABLE_VIEW.title} · ${FIELDS.name}`}
          className={inputClass}
          autoComplete="off"
        />
        <div className="grid grid-cols-2 gap-2">
          <BlockCombobox
            value={blockFilter}
            onChange={(value) => setFilter('block', value)}
            placeholder={FIELDS.block}
            ariaLabel={`${TABLE_VIEW.title} · ${FIELDS.block}`}
          />
          <input
            value={houseFilter}
            onChange={(event) => setFilter('house', event.target.value)}
            placeholder={FIELDS.housing}
            aria-label={`${TABLE_VIEW.title} · ${FIELDS.housing}`}
            className={inputClass}
            autoComplete="off"
          />
          <input
            value={locationFilter}
            onChange={(event) => setFilter('location', event.target.value)}
            placeholder={FIELDS.location}
            aria-label={`${TABLE_VIEW.title} · ${FIELDS.location}`}
            className={inputClass}
            autoComplete="off"
          />
          <input
            value={phoneFilter}
            onChange={(event) => setFilter('phone', event.target.value)}
            placeholder={FIELDS.phone}
            aria-label={`${TABLE_VIEW.title} · ${FIELDS.phone}`}
            className={inputClass}
            autoComplete="off"
          />
        </div>
      </div>
      {nameFilter || blockFilter || houseFilter || locationFilter || phoneFilter ? (
        <button
          type="button"
          onClick={clearFilters}
          className="text-xs font-semibold text-v2-action hover:underline"
        >
          {COMMON.clearFilters}
        </button>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-[10px] border border-v2-danger/20 bg-v2-danger/10 p-3 text-sm font-medium text-v2-danger"
        >
          {error}
        </p>
      ) : null}

      {loading && !data ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-12 rounded-xl" />
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState icon={Search} title={TABLE_VIEW.empty} description="غيّر عوامل التصفية أو أضف عملاء أولاً." />
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-v2-card/95 backdrop-blur">
                  <tr className="border-b border-v2-line text-[11px] text-v2-ink-3">
                    <th className="px-3 py-2.5 text-start font-semibold">{FIELDS.block}</th>
                    <th className="px-3 py-2.5 text-start font-semibold">{FIELDS.housing}</th>
                    <th className="px-3 py-2.5 text-start font-semibold">{FIELDS.name}</th>
                    <th className="px-3 py-2.5 text-start font-semibold">{FIELDS.phone}</th>
                    <th className="px-3 py-2.5 text-start font-semibold">{FIELDS.location}</th>
                    <th className="px-3 py-2.5 text-start font-semibold">{FIELDS.notes}</th>
                    <th className="px-3 py-2.5 text-end font-semibold">{TABLE_VIEW.documents}</th>
                    {data.extra_keys.map((key) => (
                      <th key={key} className="px-3 py-2.5 text-start font-semibold">
                        {key}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-v2-line/70 transition last:border-0 hover:bg-v2-muted/50"
                    >
                      <td className="px-3 py-2.5 text-v2-ink-2">{row.block ?? ''}</td>
                      <td className="px-3 py-2.5 text-start font-mono font-semibold">
                        <Link
                          className="text-v2-action hover:underline"
                          to={`/customers/${row.id}`}
                          state={{ from: location.pathname + location.search }}
                        >
                          <HouseNumber value={row.canonical_house_number} />
                        </Link>
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          className="font-medium text-v2-ink hover:text-v2-action"
                          to={`/customers/${row.id}`}
                          state={{ from: location.pathname + location.search }}
                        >
                          {row.full_name}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-v2-ink-2" dir="ltr">
                        {row.phone ?? ''}
                      </td>
                      <td className="px-3 py-2.5 text-v2-ink-2">{row.location ?? ''}</td>
                      <td className="max-w-xs truncate px-3 py-2.5 text-v2-ink-2">
                        {row.notes ?? ''}
                      </td>
                      <td className="px-3 py-2.5 text-end tabular-nums text-v2-ink-2">
                        {formatNumber(row.attachment_count)}
                      </td>
                      {data.extra_keys.map((key) => (
                        <td key={key} className="px-3 py-2.5 text-v2-ink-2">
                          {row.extra_fields?.[key] !== undefined
                            ? String(row.extra_fields[key])
                            : ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-v2-ink-3">
            <span>
              {pageLabel(data.page, Math.max(data.pages, 1))} · {formatNumber(data.total)} سجل ·
              عرض فقط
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
                disabled={loading || data.page <= 1}
                onClick={() => setPage(page - 1)}
              >
                السابق
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={loading || data.page >= data.pages}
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
