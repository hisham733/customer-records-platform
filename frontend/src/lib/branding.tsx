import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { fetchBranding, type Branding } from './brandingApi'
import { rgbRaw } from './color'

export const DEFAULT_BRANDING: Branding = {
  accent_color: '#0b2239',
  accent_color_dark: '#7e8a96',
  accent_contrast: '#fff9f0',
  accent_contrast_dark: '#1e1915',
  logo_url: '/api/branding/logo.png?v=1',
  icons: {
    '180': '/api/branding/icon-180.png?v=1',
    '192': '/api/branding/icon-192.png?v=1',
    '512': '/api/branding/icon-512.png?v=1',
    maskable: '/api/branding/icon-maskable-512.png?v=1',
  },
  version: 1,
  updated_at: '',
  is_default: true,
}

interface BrandingContextValue {
  branding: Branding
  applyBranding: (next: Branding) => void
  refresh: () => Promise<void>
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  applyBranding: () => undefined,
  refresh: async () => undefined,
})

function applyVariables(next: Branding): void {
  const root = document.documentElement
  root.style.setProperty('--brand-accent-light-raw', rgbRaw(next.accent_color))
  root.style.setProperty('--brand-accent-dark-raw', rgbRaw(next.accent_color_dark))
  root.style.setProperty('--brand-accent-contrast-light-raw', rgbRaw(next.accent_contrast))
  root.style.setProperty('--brand-accent-contrast-dark-raw', rgbRaw(next.accent_contrast_dark))
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute('content', next.accent_color)
  })
}

export function BrandingProvider({ children }: { children: ReactNode }) {
  const [branding, setBranding] = useState<Branding>(DEFAULT_BRANDING)
  const etag = useRef<string | null>(null)

  const applyBranding = useCallback((next: Branding) => {
    setBranding(next)
    etag.current = `"${next.version}"`
    applyVariables(next)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const result = await fetchBranding(etag.current)
      if (result.etag) {
        etag.current = result.etag
      }
      if (result.branding) {
        applyBranding(result.branding)
      }
    } catch {
      // Keep the last applied appearance if the server is unreachable.
    }
  }, [applyBranding])

  useEffect(() => {
    let active = true
    const load = () => {
      if (active) {
        void refresh()
      }
    }
    load()
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        load()
      }
    }, 3000)
    const onFocus = () => load()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        load()
      }
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  const value = useMemo<BrandingContextValue>(
    () => ({ branding, applyBranding, refresh }),
    [branding, applyBranding, refresh],
  )

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}

export function useBranding(): BrandingContextValue {
  return useContext(BrandingContext)
}
