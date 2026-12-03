import { ApiError, apiRequest } from './api'
import { DEFAULT_EXTENSIONS } from './fileTypes'

export interface PublicSettings {
  app_name: string
  app_short_name: string
  allowed_extensions: string[]
  max_file_size_mb: number
  max_file_size_bytes: number
  version: number
  updated_at: string
}

export interface AdminSettings extends PublicSettings {
  updated_by: string | null
  updated_by_name: string | null
}

export interface SettingsUpdate {
  app_name: string
  app_short_name: string
  allowed_extensions: string[]
  max_file_size_mb: number
}

export const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  app_name: 'سجل العملاء',
  app_short_name: 'السجل',
  allowed_extensions: DEFAULT_EXTENSIONS,
  max_file_size_mb: 30,
  max_file_size_bytes: 31_457_280,
  version: 1,
  updated_at: '',
}

function fail(response: Response): ApiError {
  return new ApiError(response.status, `http_${response.status}`, `HTTP ${response.status}`)
}

export async function fetchPublicSettings(
  etag: string | null,
): Promise<{ settings: PublicSettings | null; etag: string | null }> {
  const response = await fetch('/api/settings/public', {
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(etag ? { 'If-None-Match': etag } : {}),
    },
  })
  if (response.status === 304) {
    return { settings: null, etag }
  }
  if (!response.ok) {
    throw fail(response)
  }
  return {
    settings: (await response.json()) as PublicSettings,
    etag: response.headers.get('etag'),
  }
}

export async function getAdminSettings(): Promise<AdminSettings> {
  return apiRequest<AdminSettings>('/api/settings')
}

export async function saveSettings(payload: SettingsUpdate): Promise<AdminSettings> {
  return apiRequest<AdminSettings>('/api/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}
