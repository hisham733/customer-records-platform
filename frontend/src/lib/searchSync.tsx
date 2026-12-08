import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

export const PAGE_SIZE_OPTIONS = [20, 100, 500] as const
export const DEFAULT_PAGE_SIZE = 20

export type CustomerFilterKey = 'name' | 'block' | 'house' | 'location' | 'phone'

export interface CustomerSearchFilters {
  name: string
  block: string
  house: string
  location: string
  phone: string
  size: number
}

const CUSTOMER_FILTER_KEYS: CustomerFilterKey[] = ['name', 'block', 'house', 'location', 'phone']
const SEARCH_PATHS = new Set(['/customers', '/table', '/owners'])
const CHANNEL_NAME = 'records-search'
const STORAGE_KEY = 'records.search.sync'

function emptyFilters(): CustomerSearchFilters {
  return { name: '', block: '', house: '', location: '', phone: '', size: DEFAULT_PAGE_SIZE }
}

export function normalizePageSize(value: unknown): number {
  const parsed = Number(value)
  return PAGE_SIZE_OPTIONS.includes(parsed as (typeof PAGE_SIZE_OPTIONS)[number])
    ? parsed
    : DEFAULT_PAGE_SIZE
}

export function parsePage(value: string | null): number {
  const parsed = Number.parseInt(value ?? '1', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

export function parseCustomerFilters(params: URLSearchParams): CustomerSearchFilters {
  return {
    name: params.get('name') ?? '',
    block: params.get('block') ?? '',
    house: params.get('house') ?? '',
    location: params.get('location') ?? '',
    phone: params.get('phone') ?? '',
    size: normalizePageSize(params.get('size')),
  }
}

export function parseOwnerFilters(params: URLSearchParams): CustomerSearchFilters {
  return {
    name: params.get('q') ?? params.get('name') ?? '',
    block: params.get('block') ?? '',
    house: '',
    location: '',
    phone: '',
    size: normalizePageSize(params.get('size')),
  }
}

export function isSearchPath(pathname: string): boolean {
  return SEARCH_PATHS.has(pathname)
}

export function filtersEqual(left: CustomerSearchFilters, right: CustomerSearchFilters): boolean {
  return (
    left.name === right.name &&
    left.block === right.block &&
    left.house === right.house &&
    left.location === right.location &&
    left.phone === right.phone &&
    left.size === right.size
  )
}

export function buildCustomerSearch(filters: CustomerSearchFilters): URLSearchParams {
  const params = new URLSearchParams()
  for (const key of CUSTOMER_FILTER_KEYS) {
    const value = filters[key].trim()
    if (value) params.set(key, value)
  }
  if (filters.size !== DEFAULT_PAGE_SIZE) params.set('size', String(filters.size))
  return params
}

export function buildOwnerSearch(name: string, block: string, size: number): URLSearchParams {
  const params = new URLSearchParams()
  if (name.trim()) params.set('q', name.trim())
  if (block.trim()) params.set('block', block.trim())
  if (size !== DEFAULT_PAGE_SIZE) params.set('size', String(size))
  return params
}

export function writeCustomerSearch(
  current: URLSearchParams,
  filters: CustomerSearchFilters,
  page: number,
): URLSearchParams {
  const next = new URLSearchParams(current)
  next.delete('q')
  for (const key of CUSTOMER_FILTER_KEYS) next.delete(key)
  next.delete('page')
  next.delete('size')
  for (const key of CUSTOMER_FILTER_KEYS) {
    const value = filters[key].trim()
    if (value) next.set(key, value)
  }
  if (page > 1) next.set('page', String(page))
  if (filters.size !== DEFAULT_PAGE_SIZE) next.set('size', String(filters.size))
  return next
}

export function writeOwnerSearch(
  current: URLSearchParams,
  name: string,
  block: string,
  size: number,
  page: number,
): URLSearchParams {
  const next = new URLSearchParams(current)
  next.delete('q')
  next.delete('name')
  next.delete('block')
  next.delete('house')
  next.delete('location')
  next.delete('phone')
  next.delete('page')
  next.delete('size')
  if (name.trim()) next.set('q', name.trim())
  if (block.trim()) next.set('block', block.trim())
  if (page > 1) next.set('page', String(page))
  if (size !== DEFAULT_PAGE_SIZE) next.set('size', String(size))
  return next
}

function parseForPath(pathname: string, params: URLSearchParams): CustomerSearchFilters {
  if (pathname === '/owners') return parseOwnerFilters(params)
  if (pathname === '/customers' || pathname === '/table') return parseCustomerFilters(params)
  return emptyFilters()
}

function randomSource(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

interface SearchSyncValue {
  filters: CustomerSearchFilters
  linkFor: (path: string) => string
  publishCustomer: (filters: CustomerSearchFilters) => void
  publishOwner: (name: string, block: string, size: number) => void
}

const noop: SearchSyncValue = {
  filters: emptyFilters(),
  linkFor: (path) => path,
  publishCustomer: () => undefined,
  publishOwner: () => undefined,
}

const SearchSyncContext = createContext<SearchSyncValue | null>(null)

export function useSearchSync(): SearchSyncValue {
  return useContext(SearchSyncContext) ?? noop
}

export function SearchSyncProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [filters, setFilters] = useState<CustomerSearchFilters>(() =>
    parseForPath(location.pathname, new URLSearchParams(location.search)),
  )
  const filtersRef = useRef(filters)
  const locationRef = useRef(location)
  const sourceRef = useRef(randomSource())
  const channelRef = useRef<BroadcastChannel | null>(null)
  filtersRef.current = filters
  locationRef.current = location

  const receive = useCallback(
    (next: CustomerSearchFilters) => {
      if (filtersEqual(filtersRef.current, next)) return
      filtersRef.current = next
      setFilters(next)

      const path = locationRef.current.pathname
      if (!isSearchPath(path)) return
      const current = new URLSearchParams(locationRef.current.search)
      const params =
        path === '/owners'
          ? buildOwnerSearch(next.name, next.block, next.size)
          : buildCustomerSearch(next)
      if (path === '/customers' && current.get('scan') === '1') params.set('scan', '1')
      navigate(
        { pathname: path, search: params.toString() ? `?${params.toString()}` : '' },
        { replace: true },
      )
    },
    [navigate],
  )

  const broadcast = useCallback((next: CustomerSearchFilters) => {
    const payload = { source: sourceRef.current, filters: next }
    if (channelRef.current) {
      channelRef.current.postMessage(payload)
      return
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Storage can be unavailable in private browsing; URL state still works.
    }
  }, [])

  const applyLocal = useCallback(
    (next: CustomerSearchFilters) => {
      if (filtersEqual(filtersRef.current, next)) return
      filtersRef.current = next
      setFilters(next)
      broadcast(next)
    },
    [broadcast],
  )

  const publishCustomer = useCallback(
    (next: CustomerSearchFilters) => applyLocal(next),
    [applyLocal],
  )

  const publishOwner = useCallback(
    (name: string, block: string, size: number) => {
      applyLocal({
        ...filtersRef.current,
        name,
        block,
        size: normalizePageSize(size),
      })
    },
    [applyLocal],
  )

  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(CHANNEL_NAME)
      channelRef.current = channel
      channel.onmessage = (event: MessageEvent) => {
        const data = event.data as { source?: string; filters?: CustomerSearchFilters } | null
        if (!data?.filters || data.source === sourceRef.current) return
        receive(data.filters)
      }
      return () => {
        channel.close()
        channelRef.current = null
      }
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return
      try {
        const data = JSON.parse(event.newValue) as {
          source?: string
          filters?: CustomerSearchFilters
        }
        if (data.filters && data.source !== sourceRef.current) receive(data.filters)
      } catch {
        // Ignore malformed cross-tab messages.
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [receive])

  const linkFor = useCallback(
    (path: string) => {
      if (!isSearchPath(location.pathname)) return path
      const params =
        path === '/owners'
          ? buildOwnerSearch(filters.name, filters.block, filters.size)
          : buildCustomerSearch(filters)
      const query = params.toString()
      return query ? `${path}?${query}` : path
    },
    [filters, location.pathname],
  )

  const value = useMemo<SearchSyncValue>(
    () => ({ filters, linkFor, publishCustomer, publishOwner }),
    [filters, linkFor, publishCustomer, publishOwner],
  )

  return <SearchSyncContext.Provider value={value}>{children}</SearchSyncContext.Provider>
}

export function useCustomerSearch() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { publishCustomer } = useSearchSync()
  const [filters, setFilters] = useState<CustomerSearchFilters>(() =>
    parseCustomerFilters(searchParams),
  )
  const [page, setPageState] = useState(() => parsePage(searchParams.get('page')))

  useEffect(() => {
    const next = parseCustomerFilters(searchParams)
    setFilters((current) => (filtersEqual(current, next) ? current : next))
    setPageState(parsePage(searchParams.get('page')))
    publishCustomer(next)
  }, [searchParams, publishCustomer])

  const write = useCallback(
    (nextFilters: CustomerSearchFilters, nextPage: number) => {
      setSearchParams(writeCustomerSearch(searchParams, nextFilters, nextPage), {
        replace: true,
      })
    },
    [searchParams, setSearchParams],
  )

  const setFilter = useCallback(
    (key: CustomerFilterKey, value: string) => {
      const next = { ...filters, [key]: value }
      setFilters(next)
      setPageState(1)
      write(next, 1)
      publishCustomer(next)
    },
    [filters, publishCustomer, write],
  )

  const clearFilters = useCallback(() => {
    const next = {
      ...filters,
      name: '',
      block: '',
      house: '',
      location: '',
      phone: '',
    }
    setFilters(next)
    setPageState(1)
    write(next, 1)
    publishCustomer(next)
  }, [filters, publishCustomer, write])

  const setPage = useCallback(
    (nextPage: number) => {
      const normalized = Math.max(1, Math.floor(nextPage))
      setPageState(normalized)
      write(filters, normalized)
    },
    [filters, write],
  )

  const setSize = useCallback(
    (nextSize: number) => {
      const next = { ...filters, size: normalizePageSize(nextSize) }
      setFilters(next)
      setPageState(1)
      write(next, 1)
      publishCustomer(next)
    },
    [filters, publishCustomer, write],
  )

  return { filters, page, size: filters.size, setFilter, clearFilters, setPage, setSize }
}

export function useOwnerSearch() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { publishOwner } = useSearchSync()
  const [name, setName] = useState(() => searchParams.get('q') ?? searchParams.get('name') ?? '')
  const [block, setBlock] = useState(() => searchParams.get('block') ?? '')
  const [page, setPageState] = useState(() => parsePage(searchParams.get('page')))
  const [size, setSizeState] = useState(() => normalizePageSize(searchParams.get('size')))

  useEffect(() => {
    const nextName = searchParams.get('q') ?? searchParams.get('name') ?? ''
    const nextBlock = searchParams.get('block') ?? ''
    const nextSize = normalizePageSize(searchParams.get('size'))
    setName(nextName)
    setBlock(nextBlock)
    setPageState(parsePage(searchParams.get('page')))
    setSizeState(nextSize)
    publishOwner(nextName, nextBlock, nextSize)
  }, [searchParams, publishOwner])

  const write = useCallback(
    (nextName: string, nextBlock: string, nextSize: number, nextPage: number) => {
      setSearchParams(writeOwnerSearch(searchParams, nextName, nextBlock, nextSize, nextPage), {
        replace: true,
      })
    },
    [searchParams, setSearchParams],
  )

  const updateName = useCallback(
    (value: string) => {
      setName(value)
      setPageState(1)
      write(value, block, size, 1)
      publishOwner(value, block, size)
    },
    [block, publishOwner, size, write],
  )

  const updateBlock = useCallback(
    (value: string) => {
      setBlock(value)
      setPageState(1)
      write(name, value, size, 1)
      publishOwner(name, value, size)
    },
    [name, publishOwner, size, write],
  )

  const setPage = useCallback(
    (nextPage: number) => {
      const normalized = Math.max(1, Math.floor(nextPage))
      setPageState(normalized)
      write(name, block, size, normalized)
    },
    [block, name, size, write],
  )

  const setSize = useCallback(
    (nextSize: number) => {
      const normalized = normalizePageSize(nextSize)
      setSizeState(normalized)
      setPageState(1)
      write(name, block, normalized, 1)
      publishOwner(name, block, normalized)
    },
    [block, name, publishOwner, write],
  )

  return { name, block, page, size, updateName, updateBlock, setPage, setSize }
}
