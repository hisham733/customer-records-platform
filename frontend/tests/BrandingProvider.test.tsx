import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BrandingProvider, DEFAULT_BRANDING, useBranding } from '../src/lib/branding'
import { fetchBranding } from '../src/lib/brandingApi'

vi.mock('../src/lib/brandingApi', () => ({
  fetchBranding: vi.fn(),
  saveBranding: vi.fn(),
  resetBranding: vi.fn(),
}))

const mockedFetch = vi.mocked(fetchBranding)

function Consumer() {
  const { branding } = useBranding()
  return (
    <div>
      <span data-testid="version">{branding.version}</span>
      <span data-testid="accent">{branding.accent_color}</span>
    </div>
  )
}

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  document.documentElement.removeAttribute('style')
})

describe('BrandingProvider', () => {
  it('loads once, then refreshes only on focus after the cooldown', async () => {
    vi.useFakeTimers()
    mockedFetch.mockResolvedValueOnce({
      branding: {
        ...DEFAULT_BRANDING,
        version: 2,
        accent_color: '#3f6b5a',
        accent_color_dark: '#6f9083',
        logo_url: '/api/branding/logo.png?v=2',
      },
      etag: '"2"',
    })

    render(
      <BrandingProvider>
        <Consumer />
      </BrandingProvider>,
    )

    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByTestId('version')).toHaveTextContent('2')
    expect(document.documentElement.style.getPropertyValue('--brand-accent-light-raw')).toBe(
      '63 107 90',
    )
    expect(mockedFetch).toHaveBeenCalledTimes(1)

    await act(async () => {
      vi.advanceTimersByTime(3000)
      window.dispatchEvent(new Event('focus'))
      await Promise.resolve()
    })
    expect(mockedFetch).toHaveBeenCalledTimes(1)

    mockedFetch.mockResolvedValueOnce({
      branding: {
        ...DEFAULT_BRANDING,
        version: 3,
        accent_color: '#7a3e48',
        accent_color_dark: '#a78086',
        logo_url: '/api/branding/logo.png?v=3',
      },
      etag: '"3"',
    })

    await act(async () => {
      vi.advanceTimersByTime(60_000)
      window.dispatchEvent(new Event('focus'))
      await Promise.resolve()
    })
    expect(mockedFetch).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('version')).toHaveTextContent('3')
    expect(screen.getByTestId('accent')).toHaveTextContent('#7a3e48')
  })
})
