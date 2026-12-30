import { ApiError, apiRequest } from './api'

export interface ImportJob {
  id: string
  filename: string
  status: 'queued' | 'running' | 'completed' | 'failed'
  total_rows: number
  processed_rows: number
  created_count: number
  updated_count: number
  files_ingested_count: number
  issues_count: number
  created_by: string | null
  error_message: string | null
  created_at: string
  started_at: string | null
  finished_at: string | null
}

export interface JobList {
  items: ImportJob[]
  page: number
  page_size: number
  total: number
  pages: number
}

export interface ImportIssue {
  id: string
  row_number: number
  house_number: string | null
  block: string | null
  issue_type: string
  issue_code: string | null
  value: string | null
  message: string
}

export interface IssueGroup {
  code: string
  issue_type: string
  label: string
  count: number
  rows: number[]
}

export interface IssueList {
  items: ImportIssue[]
  page: number
  page_size: number
  total: number
  pages: number
}

async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    headers: { Accept: 'application/octet-stream' },
  })
  if (!response.ok) {
    const text = await response.text()
    let code = `http_${response.status}`
    let detail = `HTTP ${response.status}`
    try {
      const body = text ? JSON.parse(text) : null
      if (typeof body?.code === 'string') code = body.code
      if (typeof body?.detail === 'string') detail = body.detail
    } catch {
      // keep the HTTP fallback
    }
    throw new ApiError(response.status, code, detail)
  }

  const disposition = response.headers.get('content-disposition') ?? ''
  const match = disposition.match(/filename="([^"]+)"/)
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = match?.[1] ?? fallbackName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function downloadExport(): Promise<void> {
  await downloadFile('/api/excel/export', 'customers.xlsx')
}

export type RegisterColumn =
  | 'seq'
  | 'name'
  | 'block'
  | 'house'
  | 'phone'
  | 'location'
  | 'notes'

export const REGISTER_COLUMNS: { key: RegisterColumn; label: string }[] = [
  { key: 'seq', label: 'الرقم' },
  { key: 'name', label: 'الاسم' },
  { key: 'block', label: 'بلوك' },
  { key: 'house', label: 'رقم المنزل' },
  { key: 'phone', label: 'الهاتف' },
  { key: 'location', label: 'الموقع' },
  { key: 'notes', label: 'الملاحظات' },
]

export async function downloadRegisterExport(columns: RegisterColumn[]): Promise<void> {
  const search = new URLSearchParams()
  search.set('columns', columns.join(','))
  await downloadFile(`/api/excel/export-register?${search.toString()}`, 'register.xlsx')
}

export async function uploadImport(file: File): Promise<ImportJob> {
  const form = new FormData()
  form.append('file', file)
  const response = await fetch('/api/excel/import', {
    method: 'POST',
    credentials: 'same-origin',
    body: form,
    headers: { Accept: 'application/json' },
  })
  const text = await response.text()
  const body = text ? JSON.parse(text) : null
  if (!response.ok) {
    const code = typeof body?.code === 'string' ? body.code : `http_${response.status}`
    const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${response.status}`
    throw new ApiError(response.status, code, detail, body?.context ?? {})
  }
  return body.job as ImportJob
}

export async function listJobs(): Promise<JobList> {
  return apiRequest<JobList>('/api/excel/jobs?page=1&page_size=20')
}

export async function getJob(id: string): Promise<ImportJob> {
  return apiRequest<ImportJob>(`/api/excel/jobs/${id}`)
}

export async function listIssues(id: string): Promise<IssueList> {
  return apiRequest<IssueList>(`/api/excel/jobs/${id}/issues?page=1&page_size=200`)
}

export async function listIssueGroups(id: string): Promise<IssueGroup[]> {
  const body = await apiRequest<{ groups: IssueGroup[] }>(`/api/excel/jobs/${id}/issue-groups`)
  return body.groups ?? []
}

export async function downloadReport(id: string): Promise<void> {
  await downloadFile(`/api/excel/jobs/${id}/report.xlsx`, `import-${id}-issues.xlsx`)
}
