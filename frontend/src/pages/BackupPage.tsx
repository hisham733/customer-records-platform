import { useEffect, useState, type FormEvent } from 'react'

import BackupRestore from '../components/BackupRestore'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Chip from '../components/ui/Chip'
import { Field, inputClass } from '../components/ui/Field'
import { ApiError } from '../lib/api'
import {
  backupStateLabel,
  getBackupSettings,
  getBackupStatus,
  saveBackupSettings,
  type BackupSettings,
  type BackupStatus,
  type BackupWarning,
} from '../lib/backup'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { formatDateTime } from '../lib/format'
import { BACKUP_LABELS } from '../lib/strings'

const SCHEDULER_STATES: Record<string, string> = {
  idle: 'خامل',
  due: 'مستحق',
  running: 'قيد التشغيل',
  backed_up: 'تم النسخ',
  disabled: 'متوقف',
  error: 'خطأ',
}

function stateTone(state: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (state === 'ok') return 'success'
  if (state === 'stale') return 'warning'
  if (state === 'failed' || state === 'running') return 'danger'
  return 'neutral'
}

function checkLabel(value: boolean | undefined): string {
  if (value === undefined) return '—'
  return value ? 'ناجح' : 'فاشل'
}

function WarningList({ warnings }: { warnings: BackupWarning[] }) {
  if (warnings.length === 0) return null
  return (
    <ul className="mt-3 space-y-2">
      {warnings.map((warning) => (
        <li
          key={warning.code}
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
        >
          {warning.message}
        </li>
      ))}
    </ul>
  )
}

export default function BackupPage() {
  const { toast } = useDialog()
  const [settings, setSettings] = useState<BackupSettings | null>(null)
  const [status, setStatus] = useState<BackupStatus | null>(null)
  const [enabled, setEnabled] = useState(true)
  const [schedule, setSchedule] = useState('02:00')
  const [retention, setRetention] = useState(30)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    let active = true
    Promise.allSettled([getBackupSettings(), getBackupStatus()]).then(([settingsResult, statusResult]) => {
      if (!active) return
      if (settingsResult.status === 'fulfilled') {
        const next = settingsResult.value
        setSettings(next)
        setEnabled(next.enabled)
        setSchedule(next.schedule_time)
        setRetention(next.retention_sets)
      } else {
        setError(errorMessage(settingsResult.reason, 'تعذر تحميل إعدادات النسخ.'))
      }
      if (statusResult.status === 'fulfilled') {
        setStatus(statusResult.value)
      } else {
        setError(errorMessage(statusResult.reason, 'تعذر تحميل حالة النسخ.'))
      }
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => {
      getBackupStatus()
        .then(setStatus)
        .catch(() => undefined)
    }, 10_000)
    return () => window.clearInterval(timer)
  }, [])

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setFieldErrors({})
    try {
      const saved = await saveBackupSettings({
        enabled,
        schedule_time: schedule.trim(),
        retention_sets: Number(retention),
      })
      setSettings(saved)
      setEnabled(saved.enabled)
      setSchedule(saved.schedule_time)
      setRetention(saved.retention_sets)
      toast(BACKUP_LABELS.saved)
      setStatus(await getBackupStatus())
    } catch (caught) {
      if (caught instanceof ApiError) {
        const errors = caught.context.errors
        const mapped: Record<string, string> = {}
        if (Array.isArray(errors)) {
          for (const entry of errors) {
            if (entry && typeof entry === 'object') {
              const field = (entry as { field?: string }).field
              const message = (entry as { message?: string }).message
              if (field && message && !mapped[field]) mapped[field] = message
            }
          }
        }
        setFieldErrors(mapped)
      }
      setError(errorMessage(caught, 'تعذر حفظ إعدادات النسخ.'))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="py-8 text-center text-sm text-v2-ink-3">{BACKUP_LABELS.loading}</p>
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">
          {BACKUP_LABELS.title}
        </h1>
        <p className="text-sm text-v2-ink-2">{BACKUP_LABELS.description}</p>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      <Card className="p-5">
        <form onSubmit={(event) => void handleSave(event)} className="space-y-5">
          <label className="flex min-h-[44px] items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="h-4 w-4 rounded border-v2-line text-brand focus:ring-brand"
            />
            {BACKUP_LABELS.enabled}
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={BACKUP_LABELS.schedule} htmlFor="backup-time" hint="HH:MM بتوقيت المكتب.">
              <input
                id="backup-time"
                type="time"
                value={schedule}
                onChange={(event) => setSchedule(event.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field
              label={BACKUP_LABELS.retention}
              htmlFor="backup-retention"
              hint={BACKUP_LABELS.retentionHint}
              error={fieldErrors.retention_sets}
            >
              <input
                id="backup-retention"
                type="number"
                min={1}
                max={365}
                step={1}
                value={retention}
                onChange={(event) => setRetention(Number(event.target.value))}
                className={inputClass}
                required
              />
            </Field>
          </div>

          <div className="text-sm text-v2-ink-2">
            <p className="font-medium text-v2-ink">{BACKUP_LABELS.location}</p>
            <p className="mt-1 font-mono text-xs">{status?.backup_root ?? '/data/backups'}</p>
            <p className="mt-1 text-xs">{BACKUP_LABELS.locationHint}</p>
          </div>

          {fieldErrors.schedule_time ? (
            <p className="text-xs text-rose-700 dark:text-rose-300">{fieldErrors.schedule_time}</p>
          ) : null}
          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ الحفظ...' : BACKUP_LABELS.save}
          </Button>
        </form>
      </Card>

      <BackupRestore />

      {status ? (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-bold text-v2-ink">
              {BACKUP_LABELS.state}
            </h2>
            <Chip tone={stateTone(status.state)}>{backupStateLabel(status.state)}</Chip>
          </div>

          <WarningList warnings={status.warnings} />

          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-v2-ink-3">{BACKUP_LABELS.lastSuccess}</dt>
              <dd className="mt-1 font-medium">{status.last_success?.set_name ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-v2-ink-3">{BACKUP_LABELS.finishedAt}</dt>
              <dd className="mt-1">{formatDateTime(status.last_success?.finished_at ?? null)}</dd>
            </div>
            <div>
              <dt className="text-xs text-v2-ink-3">{BACKUP_LABELS.age}</dt>
              <dd className="mt-1">
                {status.last_success ? `${status.last_success.age_hours.toFixed(1)} ساعة` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-v2-ink-3">{BACKUP_LABELS.nextDue}</dt>
              <dd className="mt-1">{formatDateTime(status.next_due_at)}</dd>
            </div>
            <div>
              <dt className="text-xs text-v2-ink-3">{BACKUP_LABELS.verification}</dt>
              <dd className="mt-1">
                {status.last_success ? (status.last_success.verified ? 'ناجح' : 'غير متحقق') : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-v2-ink-3">{BACKUP_LABELS.scheduler}</dt>
              <dd className="mt-1">
                {status.scheduler
                  ? `${formatDateTime(status.scheduler.checked_at)} · ${SCHEDULER_STATES[status.scheduler.state ?? ''] ?? status.scheduler.state ?? '—'}`
                  : '—'}
              </dd>
            </div>
          </dl>

          {status.last_attempt?.checks ? (
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-v2-line pt-3 text-xs dark:border-v2-line sm:grid-cols-4">
              <span>قاعدة البيانات: {checkLabel(status.last_attempt.checks.database_dump_ok)}</span>
              <span>المستندات: {checkLabel(status.last_attempt.checks.attachments_ok)}</span>
              <span>ملفات الاستيراد: {checkLabel(status.last_attempt.checks.legacy_import_ok)}</span>
              <span>البيان: {checkLabel(status.last_attempt.checks.manifest_ok)}</span>
            </div>
          ) : null}

          {status.last_success ? (
            <p className="mt-3 text-xs text-v2-ink-3">
              العملاء: {status.last_success.customers} · المستندات: {status.last_success.attachments} · ملفات الاستيراد: {status.last_success.legacy_files}
            </p>
          ) : null}

          {status.last_attempt?.status === 'failed' && status.last_attempt.error ? (
            <p className="mt-3 text-sm text-rose-700 dark:text-rose-300">{status.last_attempt.error}</p>
          ) : null}

          {!settings ? null : (
            <p className="mt-3 text-xs text-v2-ink-3">
              الاحتفاظ: {settings.retention_sets} نسخة ناجحة · {settings.enabled ? 'تلقائي' : 'متوقف'}
            </p>
          )}
        </Card>
      ) : null}
    </div>
  )
}
