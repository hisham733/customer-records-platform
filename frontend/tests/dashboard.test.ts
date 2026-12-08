import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  DASHBOARD_REFRESH_MS,
  loadDashboard,
  resetDashboardCache,
} from '../src/lib/dashboard'
import type { OwnerHistoryPage } from '../src/lib/customers'
import type { DataQualitySummary } from '../src/lib/dataQuality'
import type { Overview } from '../src/lib/overview'
import { fetchOverview } from '../src/lib/overview'
import { listOwnerHistory } from '../src/lib/customers'
import { getDataQualitySummary } from '../src/lib/dataQuality'

vi.mock('../src/lib/overview', () => ({ fetchOverview: vi.fn() }))
vi.mock('../src/lib/customers', () => ({ listOwnerHistory: vi.fn() }))
vi.mock('../src/lib/dataQuality', () => ({ getDataQualitySummary: vi.fn() }))

const BASE_TIME = new Date('2026-12-03T10:00:00Z')

const overview: Overview = {
  customers_total: 42,
  documents_total: 7,
  storage_bytes: 1024,
  uploads_this_week: 3,
  recent_customers: [],
  activity: [],
  data_quality: null,
  backup: null,
  last_import: null,
}

const ownerPage: OwnerHistoryPage = {
  items: [],
  page: 1,
  page_size: 3,
  total: 0,
  pages: 0,
}

const quality: DataQualitySummary = {
  total_customers: 42,
  duplicate_groups: 1,
  duplicate_customers: 2,
  missing_block_customers: 3,
  invalid_house_customers: 0,
  unknown_name_customers: 0,
}

const request = { key: 'user-1', canViewCustomers: true, isAdmin: true }

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(BASE_TIME)
  resetDashboardCache()
  vi.clearAllMocks()
  vi.mocked(fetchOverview).mockResolvedValue({
    ...overview,
    data_quality: quality,
  })
  vi.mocked(listOwnerHistory).mockResolvedValue(ownerPage)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('dashboard refresh strategy', () => {
  it('fetches once, then skips while under three minutes and refreshes at three minutes', async () => {
    const first = await loadDashboard({ ...request })
    expect(first.dataQuality?.duplicate_groups).toBe(1)

    vi.setSystemTime(new Date(BASE_TIME.getTime() + DASHBOARD_REFRESH_MS - 1))
    await loadDashboard({ ...request })
    expect(fetchOverview).toHaveBeenCalledTimes(1)

    vi.setSystemTime(new Date(BASE_TIME.getTime() + DASHBOARD_REFRESH_MS))
    await loadDashboard({ ...request })
    expect(fetchOverview).toHaveBeenCalledTimes(2)
    expect(getDataQualitySummary).not.toHaveBeenCalled()
  })

  it('does not treat a failed overview request as a successful refresh', async () => {
    vi.mocked(fetchOverview)
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ ...overview, data_quality: quality })

    const failed = await loadDashboard({ ...request })
    expect(failed.overview).toBeNull()
    expect(failed.dataQuality).toBeNull()
    expect(failed.updatedAt).toBeNull()
    expect(failed.errors.overview).not.toBeNull()
    expect(failed.errors.dataQuality).toBe(failed.errors.overview)
    expect(getDataQualitySummary).not.toHaveBeenCalled()

    const retried = await loadDashboard({ ...request })
    expect(fetchOverview).toHaveBeenCalledTimes(2)
    expect(retried.overview?.customers_total).toBe(42)
    expect(retried.updatedAt).not.toBeNull()
  })

  it('does not request Data Quality separately for standard users', async () => {
    const result = await loadDashboard({ ...request, isAdmin: false })
    expect(result.dataQuality).toBeNull()
    expect(getDataQualitySummary).not.toHaveBeenCalled()
  })

  it('deduplicates concurrent loads from StrictMode remounts', async () => {
    let resolveOverview!: (value: Overview) => void
    vi.mocked(fetchOverview).mockReturnValue(
      new Promise<Overview>((resolve) => {
        resolveOverview = resolve
      }),
    )

    const first = loadDashboard({ ...request })
    const second = loadDashboard({ ...request })
    expect(fetchOverview).toHaveBeenCalledTimes(1)

    resolveOverview(overview)
    const [a, b] = await Promise.all([first, second])
    expect(a.overview?.customers_total).toBe(42)
    expect(b.overview?.customers_total).toBe(42)
  })

  it('keeps a successful overview cached even when an optional section fails', async () => {
    vi.mocked(listOwnerHistory).mockRejectedValueOnce(new Error('owner failed'))

    const result = await loadDashboard({ ...request })
    expect(result.overview?.customers_total).toBe(42)
    expect(result.errors.ownerHistory).not.toBeNull()
    expect(result.updatedAt).not.toBeNull()

    await loadDashboard({ ...request })
    expect(fetchOverview).toHaveBeenCalledTimes(1)
  })
})
