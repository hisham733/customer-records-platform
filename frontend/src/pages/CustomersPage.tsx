import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import BlockCombobox from '../components/BlockCombobox'
import CustomerTable from '../components/CustomerTable'
import HouseNumber from '../components/HouseNumber'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import EmptyState from '../components/ui/EmptyState'
import { inputClass } from '../components/ui/Field'
import { ListSkeleton } from '../components/ui/Skeleton'
import { useCan } from '../lib/auth'
import { listCustomers, type Customer, type CustomerList } from '../lib/customers'
import { errorMessage } from '../lib/errorMessages'
import { formatDate, formatNumber } from '../lib/format'
import { useCustomerSearch } from '../lib/searchSync'
import { COMMON, FIELDS, pageLabel } from '../lib/strings'
import { useDebouncedValue } from '../lib/useDebouncedValue'
import { useMediaQuery } from '../lib/useMediaQuery'

const EMPTY: CustomerList = { items: [], page: 1, page_size: 20, total: 0, pages: 0 }

export default function CustomersPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const can = useCan()
  const isDesktop = useMediaQuery('(min-width: 640px)')
  const [searchParams] = useSearchParams()
  const scanMode = searchParams.get('scan') === '1'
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
  const [data, setData] = useState<CustomerList>(EMPTY)
  const [items, setItems] = useState<Customer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const loadedRef = useRef({ key: '', page: 0 })
  const setPageRef = useRef(setPage)
  setPageRef.current = setPage

  useEffect(() => {
    const controller = new AbortController()
    const key = JSON.stringify([
      debouncedName,
      debouncedBlock,
      debouncedHouse,
      debouncedLocation,
      debouncedPhone,
      pageSize,
    ])
    const target = page
    const state = loadedRef.current
    const isNewQuery = state.key !== key
    const isDirectRestore =
      isNewQuery || target < state.page || target > state.page + 1

    if (!isNewQuery && target === state.page) {
      setLoading(false)
      return () => controller.abort()
    }

    setLoading(true)

    async function load() {
      const request = (nextPage: number) =>
        listCustomers({
          name: debouncedName,
          block: debouncedBlock,
          house: debouncedHouse,
          location: debouncedLocation,
          phone: debouncedPhone,
          page: nextPage,
          pageSize,
          signal: controller.signal,
        })

      const loadDirect = async (requested: number) => {
        const result = await request(requested)
        const corrected = Math.min(requested, Math.max(result.pages, 1))
        if (corrected !== requested) {
          return await request(corrected)
        }
        return result
      }

      const commitDirect = (result: CustomerList) => {
        loadedRef.current = { key, page: result.page }
        setData(result)
        setItems(result.items)
        if (result.page !== target) setPageRef.current(result.page)
      }

      if (isDirectRestore) {
        setItems([])
        const result = await loadDirect(target)
        if (controller.signal.aborted) return
        commitDirect(result)
      } else {
        const result = await request(target)
        if (controller.signal.aborted) return
        if (target > Math.max(result.pages, 1)) {
          const correctedResult = await request(Math.max(result.pages, 1))
          if (controller.signal.aborted) return
          commitDirect(correctedResult)
        } else {
          loadedRef.current = { key, page: target }
          setData(result)
          setItems((current) => [...current, ...result.items])
        }
      }
      setError(null)
    }

    void load()
      .catch((caught) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return
        }
        setError(errorMessage(caught))
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [
    debouncedName,
    debouncedBlock,
    debouncedHouse,
    debouncedLocation,
    debouncedPhone,
    page,
    pageSize,
  ])

  const totalPages = Math.max(data.pages, 1)
  const detailPath = (customer: Customer) =>
    scanMode ? `/customers/${customer.id}?scan=1` : `/customers/${customer.id}`

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-v2-ink">العملاء</h1>
          <p className="text-sm text-v2-ink-2">
            ترتيب البلوك ثم رقم المنزل. عبّئ حقلاً واحداً أو أكثر؛ عند تعبئة أكثر من حقل يجب أن
            تطابقها كلها.
          </p>
        </div>
        {can('customers.create') ? (
          <Button className="hidden sm:inline-flex" onClick={() => navigate('/customers/new')}>
            <Plus className="h-4 w-4" />
            {COMMON.newCustomer}
          </Button>
        ) : null}
      </header>

      {scanMode ? (
        <Card className="border-brand/30 bg-brand/5 p-3">
          <p className="text-sm font-semibold text-brand">اختر عميلاً للمسح</p>
          <p className="mt-0.5 text-xs text-v2-ink-2">
            تُفتح الكاميرا في صفحة العميل ليُرفق المسح بالسجل الصحيح.
          </p>
        </Card>
      ) : null}

      <Card className="sticky top-2 z-10 p-3">
        <div>
          <div className="space-y-2">
            <input
              value={nameFilter}
              onChange={(event) => setFilter('name', event.target.value)}
              placeholder={COMMON.filterName}
              aria-label={COMMON.filterName}
              className={inputClass}
              autoComplete="off"
            />
            <div className="grid grid-cols-2 gap-2">
              <BlockCombobox
                value={blockFilter}
                onChange={(value) => setFilter('block', value)}
                placeholder={COMMON.filterBlock}
                ariaLabel={COMMON.filterBlock}
              />
              <input
                value={houseFilter}
                onChange={(event) => setFilter('house', event.target.value)}
                placeholder={COMMON.filterHouse}
                aria-label={COMMON.filterHouse}
                className={inputClass}
                autoComplete="off"
              />
              <input
                value={locationFilter}
                onChange={(event) => setFilter('location', event.target.value)}
                placeholder={COMMON.filterLocation}
                aria-label={COMMON.filterLocation}
                className={inputClass}
                autoComplete="off"
              />
              <input
                value={phoneFilter}
                onChange={(event) => setFilter('phone', event.target.value)}
                placeholder={COMMON.filterPhone}
                aria-label={COMMON.filterPhone}
                className={inputClass}
                autoComplete="off"
              />
            </div>
          </div>
          {nameFilter || blockFilter || houseFilter || locationFilter || phoneFilter ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 text-xs font-semibold text-v2-action hover:underline"
            >
              {COMMON.clearFilters}
            </button>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-v2-ink-3">
            <span>{formatNumber(data.total)} نتيجة</span>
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
          </div>
        </div>
      </Card>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {loading && items.length === 0 ? (
        <ListSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          title="لا يوجد عملاء مطابقون."
          description="غيّر البلوك أو رقم المنزل أو المالك."
        />
      ) : isDesktop ? (
        <CustomerTable customers={items} scan={scanMode} />
      ) : (
        <ul className="space-y-3">
          {items.map((customer) => (
            <li key={customer.id}>
              <Link
                to={detailPath(customer)}
                state={{ from: location.pathname + location.search }}
                className="block"
              >
                <Card interactive className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-mono text-lg font-semibold text-brand">
                      <HouseNumber value={customer.canonical_house_number} />
                    </p>
                    <span className="text-xs text-v2-ink-3">
                      {formatDate(customer.updated_at)}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-v2-ink">{customer.full_name}</p>
                  {customer.block ? (
                    <p className="mt-1 text-xs text-v2-ink-3">
                      {FIELDS.block}: {customer.block}
                    </p>
                  ) : null}
                  {customer.phone ? (
                    <p className="mt-1 text-xs text-v2-ink-3">
                      {FIELDS.phone}: <span dir="ltr">{customer.phone}</span>
                    </p>
                  ) : null}
                  {customer.location ? (
                    <p className="mt-1 text-xs text-v2-ink-3">
                      {FIELDS.location}: {customer.location}
                    </p>
                  ) : null}
                  {customer.notes ? (
                    <p className="mt-1 line-clamp-2 text-sm text-v2-ink-2">{customer.notes}</p>
                  ) : null}
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between text-sm text-v2-ink-3">
        <span>{pageLabel(data.page, totalPages)}</span>
        {data.page < totalPages ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => setPage(page + 1)}
          >
            {COMMON.next}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
