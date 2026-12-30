import { useCallback, useEffect, useRef } from 'react'

export const CONFIG_REFRESH_COOLDOWN_MS = 60_000

/**
 * Load public configuration once on mount, then only refresh on focus/visibility
 * after a cooldown. No background polling; manual refresh always bypasses it.
 */
export function useConfigRefresh(
  load: () => Promise<void>,
  cooldownMs: number = CONFIG_REFRESH_COOLDOWN_MS,
): () => Promise<void> {
  const lastAttempt = useRef(0)
  const inFlight = useRef(false)

  const run = useCallback(
    async (force: boolean) => {
      if (inFlight.current) return
      if (!force && Date.now() - lastAttempt.current < cooldownMs) return
      inFlight.current = true
      lastAttempt.current = Date.now()
      try {
        await load()
      } finally {
        inFlight.current = false
      }
    },
    [load, cooldownMs],
  )

  useEffect(() => {
    void run(true)

    const onFocus = () => {
      void run(false)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void run(false)
      }
    }

    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [run])

  return useCallback(() => run(true), [run])
}
