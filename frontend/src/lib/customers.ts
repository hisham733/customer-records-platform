import { apiRequest } from './api'

export interface Customer {
  id: string
  canonical_house_number: string
  raw_house_number: string
  house_number_sort_key: string
  full_name: string
  block?: string | null
  phone?: string | null
  location?: string | null
  latitude?: number | null
  longitude?: number | null
  notes: string | null
  extra_fields: Record<string, unknown>
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface CustomerList {
  items: Customer[]
  page: number
  page_size: number
  total: number
  pages: number
}

export interface CustomerCreatePayload {
  raw_house_number: string
  full_name: string
  block: string
  phone?: string | null
  location?: string | null
  latitude?: number | null
  longitude?: number | null
  notes?: string | null
  extra_fields?: Record<string, unknown>
}

export interface CustomerUpdatePayload {
  raw_house_number?: string
  full_name?: string
  block?: string | null
  phone?: string | null
  location?: string | null
  latitude?: number | null
  longitude?: number | null
  notes?: string | null
  extra_fields?: Record<string, unknown>
}

export async function listCustomers(params: {
  q?: string
  name?: string
  block?: string
  house?: string
  location?: string
  phone?: string
  owner?: string
  page?: number
  pageSize?: number
  signal?: AbortSignal
}): Promise<CustomerList> {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  if (params.name) search.set('name', params.name)
  if (params.block) search.set('block', params.block)
  if (params.house) search.set('house', params.house)
  if (params.location) search.set('location', params.location)
  if (params.phone) search.set('phone', params.phone)
  if (params.owner) search.set('owner', params.owner)
  search.set('page', String(params.page ?? 1))
  search.set('page_size', String(params.pageSize ?? 20))
  return apiRequest<CustomerList>(`/api/customers?${search.toString()}`, {
    signal: params.signal,
  })
}

export async function getCustomer(id: string): Promise<Customer> {
  return apiRequest<Customer>(`/api/customers/${id}`)
}

export async function createCustomer(payload: CustomerCreatePayload): Promise<Customer> {
  return apiRequest<Customer>('/api/customers', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateCustomer(
  id: string,
  payload: CustomerUpdatePayload,
): Promise<Customer> {
  return apiRequest<Customer>(`/api/customers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteCustomer(id: string): Promise<void> {
  await apiRequest<null>(`/api/customers/${id}`, { method: 'DELETE' })
}

export interface OwnerChangePayload {
  owner_name: string
}

export interface OwnerHistoryItem {
  id: string
  customer_id: string
  house_number: string
  raw_house_number: string
  block: string | null
  owner_name: string
  previous_name: string | null
  action: 'initial' | 'changed' | 'restored'
  changed_at: string
  changed_by_name: string | null
  current_owner: string
}

export interface OwnerHistoryPage {
  items: OwnerHistoryItem[]
  page: number
  page_size: number
  total: number
  pages: number
}

export interface CustomerTableRow extends Customer {
  attachment_count: number
}

export interface CustomerTableData {
  items: CustomerTableRow[]
  extra_keys: string[]
  total: number
  page: number
  page_size: number
  pages: number
}

export async function changeOwner(id: string, ownerName: string): Promise<Customer> {
  const payload: OwnerChangePayload = { owner_name: ownerName }
  return apiRequest<Customer>(`/api/customers/${id}/owner`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function listOwnerHistory(params: {
  q?: string
  customerId?: string
  page?: number
  pageSize?: number
  signal?: AbortSignal
}): Promise<OwnerHistoryPage> {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  if (params.customerId) search.set('customer_id', params.customerId)
  search.set('page', String(params.page ?? 1))
  search.set('page_size', String(params.pageSize ?? 20))
  return apiRequest<OwnerHistoryPage>(`/api/customers/owner-history?${search.toString()}`, {
    signal: params.signal,
  })
}

export async function listBlocks(): Promise<string[]> {
  const body = await apiRequest<{ blocks: string[] }>('/api/customers/blocks')
  return body.blocks ?? []
}

export async function fetchCustomersTable(params: {
  q?: string
  name?: string
  block?: string
  house?: string
  location?: string
  phone?: string
  owner?: string
  page?: number
  pageSize?: number
  signal?: AbortSignal
} = {}): Promise<CustomerTableData> {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  if (params.name) search.set('name', params.name)
  if (params.block) search.set('block', params.block)
  if (params.house) search.set('house', params.house)
  if (params.location) search.set('location', params.location)
  if (params.phone) search.set('phone', params.phone)
  if (params.owner) search.set('owner', params.owner)
  search.set('page', String(params.page ?? 1))
  search.set('page_size', String(params.pageSize ?? 20))
  return apiRequest<CustomerTableData>(`/api/customers/table?${search.toString()}`, {
    signal: params.signal,
  })
}

export interface OwnerRegisterOwner {
  name: string
  is_current: boolean
  times: number
}

export interface OwnerRegisterItem {
  customer_id: string
  house_number: string
  raw_house_number: string
  block: string | null
  current_owner: string
  changes: number
  last_changed_at: string | null
  owners: OwnerRegisterOwner[]
}

export interface OwnerRegisterPage {
  items: OwnerRegisterItem[]
  page: number
  page_size: number
  total: number
  pages: number
}

export async function listOwnerRegister(params: {
  q?: string
  block?: string
  page?: number
  pageSize?: number
  signal?: AbortSignal
}): Promise<OwnerRegisterPage> {
  const search = new URLSearchParams()
  if (params.q) search.set('q', params.q)
  if (params.block) search.set('block', params.block)
  search.set('page', String(params.page ?? 1))
  search.set('page_size', String(params.pageSize ?? 20))
  return apiRequest<OwnerRegisterPage>(`/api/customers/owners?${search.toString()}`, {
    signal: params.signal,
  })
}
