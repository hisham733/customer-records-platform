import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { DEFAULT_PUBLIC_SETTINGS, fetchPublicSettings, type PublicSettings } from './settingsApi'
import { useConfigRefresh } from './useConfigRefresh'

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

  const load = useCallback(async () => {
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

  const refresh = useConfigRefresh(load)

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, applySettings, refresh }),
    [settings, applySettings, refresh],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext)
}
