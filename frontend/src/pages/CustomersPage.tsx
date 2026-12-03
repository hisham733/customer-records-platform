import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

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
import { COMMON, FIELDS, pageLabel } from '../lib/strings'
import { useDebouncedValue } from '../lib/useDebouncedValue'
import { useMediaQuery } from '../lib/useMediaQuery'

const EMPTY: CustomerList = { items: [], page: 1, page_size: 50, total: 0, pages: 0 }

export default function CustomersPage() {
  const navigate = useNavigate()
  const can = useCan()
  const isDesktop = useMediaQuery('(min-width: 640px)')
  const [searchParams] = useSearchParams()
  const scanMode = searchParams.get('scan') === '1'
  const [nameFilter, setNameFilter] = useState('')
  const [blockFilter, setBlockFilter] = useState('')
  const [houseFilter, setHouseFilter] = useState('')
  const [locationFilter, setLocationFilter] = useState('')
  const [phoneFilter, setPhoneFilter] = useState('')
  const debouncedName = useDebouncedValue(nameFilter.trim(), 250)
  const debouncedBlock = useDebouncedValue(blockFilter.trim(), 250)
  const debouncedHouse = useDebouncedValue(houseFilter.trim(), 250)
  const debouncedLocation = useDebouncedValue(locationFilter.trim(), 250)
  const debouncedPhone = useDebouncedValue(phoneFilter.trim(), 250)
  const [data, setData] = useState<CustomerList>(EMPTY)
  const [items, setItems] = useState<Customer[]>([])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(500)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    listCustomers({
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
        setItems((current) => (page === 1 ? result.items : [...current, ...result.items]))
        setError(null)
      })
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
  }, [debouncedName, debouncedBlock, debouncedHouse, debouncedLocation, debouncedPhone, page, pageSize])

  const totalPages = Math.max(data.pages, 1)
  const detailPath = (customer: Customer) =>
    scanMode ? `/customers/${customer.id}?scan=1` : `/customers/${customer.id}`

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-v2-ink">
            العملاء
          </h1>
          <p className="text-sm text-v2-ink-2">
            ترتيب البلوك ثم السكن. البحث بالاسم أو السكن أو البلوك أو الموقع أو الهاتف (أي حقل).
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
              onChange={(event) => {
                setNameFilter(event.target.value)
                setPage(1)
              }}
              placeholder={COMMON.filterName}
              aria-label={COMMON.filterName}
              className={inputClass}
              autoComplete="off"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={blockFilter}
                onChange={(event) => {
                  setBlockFilter(event.target.value)
                  setPage(1)
                }}
                placeholder={COMMON.filterBlock}
                aria-label={COMMON.filterBlock}
                className={inputClass}
                autoComplete="off"
              />
              <input
                value={houseFilter}
                onChange={(event) => {
                  setHouseFilter(event.target.value)
                  setPage(1)
                }}
                placeholder={COMMON.filterHouse}
                aria-label={COMMON.filterHouse}
                className={inputClass}
                autoComplete="off"
              />
              <input
                value={locationFilter}
                onChange={(event) => {
                  setLocationFilter(event.target.value)
                  setPage(1)
                }}
                placeholder={COMMON.filterLocation}
                aria-label={COMMON.filterLocation}
                className={inputClass}
                autoComplete="off"
              />
              <input
                value={phoneFilter}
                onChange={(event) => {
                  setPhoneFilter(event.target.value)
                  setPage(1)
                }}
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
              onClick={() => {
                setNameFilter('')
                setBlockFilter('')
                setHouseFilter('')
                setLocationFilter('')
                setPhoneFilter('')
                setPage(1)
              }}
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
                onChange={(event) => {
                  setPage(1)
                  setPageSize(Number(event.target.value))
                }}
                className="rounded-lg border border-v2-line bg-v2-card px-2 py-1 text-xs text-v2-ink-2"
              >
                <option value={250}>250</option>
                <option value={500}>500</option>
                <option value={1000}>1000</option>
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

      {loading && page === 1 ? (
        <ListSkeleton rows={4} />
      ) : items.length === 0 ? (
        <EmptyState title="لا يوجد عملاء مطابقون." description="غيّر البلوك أو السكن أو المالك." />
      ) : isDesktop ? (
        <CustomerTable customers={items} scan={scanMode} />
      ) : (
        <ul className="space-y-3">
          {items.map((customer) => (
            <li key={customer.id}>
              <Link to={detailPath(customer)} className="block">
                <Card interactive className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-mono text-lg font-semibold text-brand">
                      <HouseNumber value={customer.canonical_house_number} />
                    </p>
                    <span className="text-xs text-v2-ink-3">
                      {formatDate(customer.updated_at)}
                    </span>
                  </div>
                  <p className="mt-1 font-medium text-v2-ink">
                    {customer.full_name}
                  </p>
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
                    <p className="mt-1 line-clamp-2 text-sm text-v2-ink-2">
                      {customer.notes}
                    </p>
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
            onClick={() => setPage((current) => current + 1)}
          >
            {COMMON.next}
          </Button>
        ) : null}
      </div>

    </div>
  )
}
