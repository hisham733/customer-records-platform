import { listOwnerHistory, type OwnerHistoryPage } from './customers'
import { type DataQualitySummary } from './dataQuality'
import { errorMessage } from './errorMessages'
import { fetchOverview, type Overview } from './overview'

export const DASHBOARD_REFRESH_MS = 3 * 60 * 1000

export interface DashboardErrors {
  overview: string | null
  ownerHistory: string | null
  dataQuality: string | null
}

export interface DashboardData {
  overview: Overview | null
  ownerHistory: OwnerHistoryPage | null
  dataQuality: DataQualitySummary | null
  errors: DashboardErrors
  updatedAt: number | null
}

interface DashboardRequest {
  key: string
  canViewCustomers: boolean
  isAdmin: boolean
  force?: boolean
}

interface CacheEntry {
  key: string
  at: number
  data: Omit<DashboardData, 'updatedAt'>
}

let cache: CacheEntry | null = null
let inflight: { key: string; promise: Promise<DashboardData> } | null = null

function isFresh(entry: CacheEntry, now: number): boolean {
  return now - entry.at < DASHBOARD_REFRESH_MS
}

export function getCachedDashboard(key: string, now = Date.now()): DashboardData | null {
  if (!cache || cache.key !== key || !isFresh(cache, now)) {
    return null
  }
  return { ...cache.data, updatedAt: cache.at }
}

export function resetDashboardCache(): void {
  cache = null
  inflight = null
}

async function runRequest(request: DashboardRequest): Promise<DashboardData> {
  const overviewTask = request.canViewCustomers
    ? fetchOverview()
    : Promise.resolve<Overview | null>(null)
  const ownerTask = request.canViewCustomers
    ? listOwnerHistory({ pageSize: 3 })
    : Promise.resolve<OwnerHistoryPage | null>(null)
  const [overviewResult, ownerResult] = await Promise.allSettled([
    overviewTask,
    ownerTask,
  ])

  const errors: DashboardErrors = {
    overview: null,
    ownerHistory: null,
    dataQuality: null,
  }

  let overview: Overview | null = null
  if (overviewResult.status === 'fulfilled') {
    overview = overviewResult.value
  } else {
    errors.overview = errorMessage(overviewResult.reason, 'تعذر تحميل النظرة العامة.')
  }

  let ownerHistory: OwnerHistoryPage | null = null
  if (ownerResult.status === 'fulfilled') {
    ownerHistory = ownerResult.value
  } else {
    errors.ownerHistory = errorMessage(ownerResult.reason, 'تعذر تحميل تغييرات الملكية.')
  }

  const dataQuality: DataQualitySummary | null = request.isAdmin
    ? overview?.data_quality ?? null
    : null
  if (request.isAdmin) {
    if (overviewResult.status === 'rejected') {
      errors.dataQuality = errors.overview ?? 'تعذر تحميل جودة البيانات.'
    } else if (!dataQuality) {
      errors.dataQuality = 'تعذر تحميل جودة البيانات.'
    }
  }

  if (overview) {
    const at = Date.now()
    cache = {
      key: request.key,
      at,
      data: { overview, ownerHistory, dataQuality, errors },
    }
    return { overview, ownerHistory, dataQuality, errors, updatedAt: at }
  }

  // A failed refresh is never treated as a successful one and must not keep
  // serving an older payload as if it were current.
  cache = null
  return { overview: null, ownerHistory, dataQuality, errors, updatedAt: null }
}

export function loadDashboard(request: DashboardRequest): Promise<DashboardData> {
  if (!request.force) {
    const cached = getCachedDashboard(request.key)
    if (cached) {
      return Promise.resolve(cached)
    }
  }

  if (inflight && inflight.key === request.key) {
    return inflight.promise
  }

  const promise = runRequest(request)
  inflight = { key: request.key, promise }
  return promise.finally(() => {
    if (inflight && inflight.promise === promise) {
      inflight = null
    }
  })
}
