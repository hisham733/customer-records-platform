import { useCallback, useEffect, useRef, useState } from 'react'

import CameraCheck from '../components/CameraCheck'
import Card from '../components/ui/Card'
import Chip from '../components/ui/Chip'
import InstallHint from '../components/InstallHint'
import { fetchStatus, type SystemStatus } from '../lib/api'
import { formatBytes, formatServerTime, partLabel } from '../lib/format'

const REFRESH_MS = 10_000

const STATE_LABELS: Record<string, string> = {
  running: 'يعمل',
  failed: 'متعطل',
  unknown: 'غير معروف',
}

function StateBadge({ state }: { state: string }) {
  const tone = state === 'running' ? 'success' : state === 'failed' ? 'danger' : 'warning'
  return <Chip tone={tone}>{STATE_LABELS[state] ?? state}</Chip>
}

export default function StatusPage() {
  const [status, setStatus] = useState<SystemStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)

  const load = useCallback(async () => {
    try {
      const next = await fetchStatus()
      if (mounted.current) {
        setStatus(next)
        setError(null)
      }
    } catch {
      if (mounted.current) {
        setError('تعذر الوصول إلى النظام. تحقق من الخادم أو اتصال الشبكة.')
      }
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void load()
    const timer = window.setInterval(() => void load(), REFRESH_MS)
    return () => {
      mounted.current = false
      window.clearInterval(timer)
    }
  }, [load])

  const parts = status ? Object.entries(status.parts) : []
  const reachable = status !== null && !error

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-v2-ink">
            حالة النظام
          </h1>
          <p className="text-sm text-v2-ink-2">
            تشخيص المنظومة للمستخدمين المسجّلين. لا تُعرض بيانات العملاء هنا.
          </p>
        </div>
        <span
          data-testid="reachable"
          className={`rounded-full px-3 py-1 text-sm font-medium ${
            reachable
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
              : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200'
          }`}
        >
          {reachable ? 'النظام متاح' : 'النظام غير متاح'}
        </span>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-4 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      <section>
        <h2 className="font-serif text-xl font-bold text-v2-ink">
          المكوّنات
        </h2>
        <Card className="mt-3 divide-y divide-v2-line dark:divide-v2-line">
          {parts.length === 0 ? (
            <p className="p-4 text-sm text-v2-ink-3">
              في انتظار أول استجابة للحالة...
            </p>
          ) : (
            parts.map(([key, part]) => (
              <div key={key} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div>
                  <p className="font-medium text-v2-ink">{partLabel(key)}</p>
                  <p className="text-xs text-v2-ink-3">{part.path ?? key}</p>
                  {part.state === 'failed' && part.detail ? (
                    <p className="text-xs text-rose-700 dark:text-rose-300">{part.detail}</p>
                  ) : null}
                </div>
                <StateBadge state={part.state} />
              </div>
            ))
          )}
        </Card>
      </section>

      {status ? (
        <section className="grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-v2-ink-3">الإصدار</p>
            <p className="mt-1 font-medium text-v2-ink">{status.version}</p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-v2-ink-3">
              وقت الخادم
            </p>
            <p className="mt-1 font-medium text-v2-ink">
              {formatServerTime(status.server_time)}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-xs uppercase tracking-wide text-v2-ink-3">
              المساحة المتاحة
            </p>
            <p className="mt-1 font-medium text-v2-ink">
              {formatBytes(status.disk_free_bytes)}
            </p>
            {status.offline_ok ? (
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">يعمل دون اتصال</p>
            ) : null}
          </Card>
        </section>
      ) : null}

      <InstallHint />
      <CameraCheck />
    </div>
  )
}
