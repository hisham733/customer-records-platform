import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../src/lib/api'
import { fetchBranding } from '../src/lib/brandingApi'

const branding = {
  accent_color: '#a84a26',
  accent_color_dark: '#be775c',
  accent_contrast: '#fff9f0',
  accent_contrast_dark: '#1e1915',
  logo_url: '/api/branding/logo.png?v=2',
  icons: {},
  version: 2,
  updated_at: '2026-11-25T12:00:00Z',
  is_default: true,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('branding API client', () => {
  it('returns branding and the ETag', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(branding), { status: 200, headers: { ETag: '"2"' } })),
    )
    const result = await fetchBranding(null)
    expect(result.branding?.version).toBe(2)
    expect(result.etag).toBe('"2"')
  })

  it('returns null on 304', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 304 })))
    const result = await fetchBranding('"2"')
    expect(result.branding).toBeNull()
    expect(result.etag).toBe('"2"')
  })

  it('throws an ApiError with the backend code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ detail: 'Branding validation failed', code: 'validation_error' }),
            { status: 422 },
          ),
      ),
    )
    await expect(fetchBranding(null)).rejects.toBeInstanceOf(ApiError)
  })
})
