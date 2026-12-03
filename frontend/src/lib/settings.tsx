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

import { DEFAULT_PUBLIC_SETTINGS, fetchPublicSettings, type PublicSettings } from './settingsApi'

interface SettingsContextValue {
  settings: PublicSettings
  applySettings: (next: PublicSettings) => void
  refresh: () => Promise<void>
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_PUBLIC_SETTINGS,
  applySettings: () => undefined,
  refresh: async () => undefined,
})

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PublicSettings>(DEFAULT_PUBLIC_SETTINGS)
  const etag = useRef<string | null>(null)

  const applySettings = useCallback((next: PublicSettings) => {
    setSettings(next)
    etag.current = `"${next.version}"`
    if (typeof document !== 'undefined') {
      document.title = next.app_name
    }
  }, [])

  const refresh = useCallback(async () => {
    try {
      const result = await fetchPublicSettings(etag.current)
      if (result.etag) {
        etag.current = result.etag
      }
      if (result.settings) {
        applySettings(result.settings)
      }
    } catch {
      // Keep the last known settings while the server is unreachable.
    }
  }, [applySettings])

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
    window.addEventListener('focus', onFocus)
    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh])

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, applySettings, refresh }),
    [settings, applySettings, refresh],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext)
}
