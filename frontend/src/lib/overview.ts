import { apiRequest } from './api'
import type { AuditEvent } from './audit'

export interface OverviewCustomer {
  id: string
  canonical_house_number: string
  full_name: string
  block: string | null
  attachment_count: number
  updated_at: string
}

export interface OverviewDataQuality {
  total_customers: number
  duplicate_groups: number
  duplicate_customers: number
  missing_block_customers: number
  invalid_house_customers: number
  unknown_name_customers: number
}

export interface OverviewBackup {
  state: string
  enabled: boolean
  last_success: {
    finished_at: string
    age_hours: number
  } | null
  last_attempt: {
    status: string
    finished_at: string | null
  } | null
  warnings: { code: string; message: string }[]
}

export interface OverviewImport {
  id: string
  filename: string
  status: string
  total_rows: number
  created_count: number
  updated_count: number
  issues_count: number
  created_at: string
  finished_at: string | null
}

export interface OverviewTrends {
  customers: number[]
  documents: number[]
  storage: number[]
  uploads: number[]
}

export interface Overview {
  customers_total: number
  documents_total: number
  storage_bytes: number
  uploads_this_week: number
  trends?: OverviewTrends
  recent_customers: OverviewCustomer[]
  activity: AuditEvent[] | null
  data_quality: OverviewDataQuality | null
  backup: OverviewBackup | null
  last_import: OverviewImport | null
}

export async function fetchOverview(signal?: AbortSignal): Promise<Overview> {
  return apiRequest<Overview>('/api/overview', { signal })
}
