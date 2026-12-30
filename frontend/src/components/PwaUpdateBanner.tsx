import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

import Button from './ui/Button'

export default function PwaUpdateBanner() {
  const location = useLocation()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return
    }
    const onControllerChange = () => setReady(true)
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange)

    let interval: number | undefined
    navigator.serviceWorker
      .getRegistration()
      .then((registration) => {
        if (!registration) return
        interval = window.setInterval(() => {
          void registration.update().catch(() => undefined)
        }, 60_000)
      })
      .catch(() => undefined)

    return () => {
      navigator.serviceWorker.removeEventListener(
        'controllerchange',
        onControllerChange,
      )
      if (interval !== undefined) window.clearInterval(interval)
    }
  }, [])

  if (!ready || location.pathname !== '/') return null

  return (
    <div className="fixed inset-x-0 bottom-20 z-50 mx-auto flex w-[min(92vw,28rem)] items-center justify-between gap-3 rounded-xl border border-v2-line bg-v2-card p-3 shadow-v2-md">
      <p className="text-sm font-medium text-v2-ink">
        تحديث جديد جاهز. أعد التحميل لرؤية آخر نسخة.
      </p>
      <Button size="sm" onClick={() => window.location.reload()}>
        إعادة التحميل
      </Button>
    </div>
  )
}
