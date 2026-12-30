import { apiRequest } from './api'

export interface DataQualitySummary {
  total_customers: number
  duplicate_groups: number
  duplicate_customers: number
  missing_block_customers: number
  invalid_house_customers: number
  unknown_name_customers: number
}

export interface DuplicateMember {
  id: string
  canonical_house_number: string
  raw_house_number: string
  full_name: string
  block: string | null
  attachment_count: number
  updated_at: string
}

export interface DuplicateGroup {
  group_key: string
  name: string
  block: string
  member_count: number
  members: DuplicateMember[]
}

export interface DuplicatePage {
  items: DuplicateGroup[]
  page: number
  page_size: number
  total: number
  pages: number
}

export interface MissingBlockRecord {
  id: string
  canonical_house_number: string
  raw_house_number: string
  full_name: string
  block: string | null
  attachment_count: number
  updated_at: string
}

export interface MissingBlockPage {
  items: MissingBlockRecord[]
  page: number
  page_size: number
  total: number
  pages: number
}

export interface InvalidHouseRecord {
  id: string
  canonical_house_number: string
  raw_house_number: string
  full_name: string
  block: string
  attachment_count: number
  updated_at: string
}

export interface InvalidHousePage {
  items: InvalidHouseRecord[]
  page: number
  page_size: number
  total: number
  pages: number
}

export async function getDataQualitySummary(): Promise<DataQualitySummary> {
  return apiRequest<DataQualitySummary>('/api/data-quality/summary')
}

export async function getDuplicateGroups(page = 1): Promise<DuplicatePage> {
  return apiRequest<DuplicatePage>(`/api/data-quality/duplicates?page=${page}&page_size=25`)
}

export async function getMissingBlock(page = 1): Promise<MissingBlockPage> {
  return apiRequest<MissingBlockPage>(`/api/data-quality/missing-block?page=${page}&page_size=50`)
}

export async function getInvalidHouses(page = 1): Promise<InvalidHousePage> {
  return apiRequest<InvalidHousePage>(`/api/data-quality/invalid-houses?page=${page}&page_size=50`)
}
