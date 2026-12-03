import { ApiError } from './api'

export interface Branding {
  accent_color: string
  accent_color_dark: string
  accent_contrast: string
  accent_contrast_dark: string
  logo_url: string
  icons: Record<string, string>
  version: number
  updated_at: string
  is_default: boolean
}

async function fail(response: Response): Promise<never> {
  const body = (await response.json().catch(() => null)) as
    | { detail?: string; code?: string; context?: Record<string, unknown> }
    | null
  throw new ApiError(
    response.status,
    typeof body?.code === 'string' ? body.code : `http_${response.status}`,
    typeof body?.detail === 'string' ? body.detail : `HTTP ${response.status}`,
    body?.context ?? {},
  )
}

export async function fetchBranding(
  etag: string | null,
): Promise<{ branding: Branding | null; etag: string | null }> {
  const response = await fetch('/api/branding', {
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      ...(etag ? { 'If-None-Match': etag } : {}),
    },
  })
  if (response.status === 304) {
    return { branding: null, etag }
  }
  if (!response.ok) {
    return fail(response)
  }
  return {
    branding: (await response.json()) as Branding,
    etag: response.headers.get('etag'),
  }
}

export async function saveBranding(form: FormData): Promise<Branding> {
  const response = await fetch('/api/branding', {
    method: 'PUT',
    body: form,
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) {
    return fail(response)
  }
  return (await response.json()) as Branding
}

export async function resetBranding(): Promise<void> {
  const response = await fetch('/api/branding', {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  if (!response.ok) {
    return fail(response)
  }
}
