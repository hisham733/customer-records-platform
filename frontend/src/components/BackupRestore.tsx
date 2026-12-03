import { RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import Button from './ui/Button'
import Card from './ui/Card'
import Chip from './ui/Chip'
import { Field, inputClass } from './ui/Field'
import { ApiError } from '../lib/api'
import {
  getRestoreState,
  listBackupSets,
  startBackupRestore,
  type BackupRestoreState,
  type BackupSet,
} from '../lib/backup'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { formatDateTime, formatNumber } from '../lib/format'
import { BACKUP_LABELS } from '../lib/strings'

const STEPS: Record<string, string> = {
  queued: 'في الانتظار',
  safety: 'إنشاء نسخة أمان',
  database: 'استعادة قاعدة البيانات',
  files: 'استعادة المستندات',
  migrate: 'تحديث قاعدة البيانات',
  audit: 'تسجيل العملية',
}

export default function BackupRestore() {
  const { toast } = useDialog()
  const [sets, setSets] = useState<BackupSet[]>([])
  const [target, setTarget] = useState<BackupSet | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const [state, setState] = useState<BackupRestoreState | null>(null)
  const [overlay, setOverlay] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadSets = useCallback(async () => {
    try {
      const result = await listBackupSets()
      setSets(result.sets)
      setError(null)
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'maintenance') return
      setError(errorMessage(caught, 'تعذر تحميل النسخ المتاحة.'))
    }
  }, [])

  useEffect(() => {
    void loadSets()
    getRestoreState()
      .then((result) => {
        setState(result)
        if (result.status === 'running') setOverlay(true)
      })
      .catch(() => undefined)
  }, [loadSets])

  useEffect(() => {
    if (state?.status !== 'running') return
    const timer = window.setInterval(() => {
      getRestoreState()
        .then(setState)
        .catch(() => undefined)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [state?.status])

  useEffect(() => {
    if (state?.status === 'success' || state?.status === 'failed') {
      void loadSets()
    }
  }, [state?.status, loadSets])

  async function start() {
    if (!target) return
    setBusy(true)
    setError(null)
    try {
      setState(await startBackupRestore(target.set_name))
      setOverlay(true)
      setTarget(null)
      setConfirmation('')
      toast(BACKUP_LABELS.restoreRunning)
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر بدء الاستعادة.'))
    } finally {
      setBusy(false)
    }
  }

  const latest = sets.find((item) => item.status === 'success') ?? null
  const running = state?.status === 'running'

  return (
    <>
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-bold text-v2-ink">
              {BACKUP_LABELS.setsTitle}
            </h2>
            <p className="mt-1 text-xs text-v2-ink-3">
              كل نسخة مكتملة يمكن استعادتها؛ تُنشأ نسخة أمان تلقائياً قبل أي استعادة.
            </p>
          </div>
          {latest ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || running}
              onClick={() => {
                setTarget(latest)
                setConfirmation('')
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {BACKUP_LABELS.restoreLatest}
            </Button>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
            {error}
          </p>
        ) : null}

        {sets.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-v2-line p-4 text-sm text-v2-ink-3">
            {BACKUP_LABELS.setsEmpty}
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-v2-line">
            {sets.map((item) => (
              <li key={item.set_name} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold text-v2-ink" dir="ltr">
                    {item.set_name}
                  </p>
                  <p className="mt-0.5 text-xs text-v2-ink-3">
                    {item.label ? `${item.label} · ` : ''}
                    {formatNumber(item.customers)} عميل · {formatNumber(item.attachments)} مستند ·{' '}
                    مراجعة {item.db_revision ?? '—'} · {formatDateTime(item.finished_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Chip tone={item.status === 'success' ? 'success' : 'danger'}>
                    {item.status === 'success' ? 'مكتملة' : item.status}
                  </Chip>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={item.status !== 'success' || busy || running}
                    onClick={() => {
                      setTarget(item)
                      setConfirmation('')
                    }}
                  >
                    {BACKUP_LABELS.restore}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {target ? (
          <div className="mt-4 rounded-xl border border-amber-300/60 bg-amber-50 p-4 dark:border-amber-700/50 dark:bg-amber-950/30">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              {BACKUP_LABELS.restore} {target.set_name}
            </p>
            <p className="mt-1 text-xs text-amber-900/80 dark:text-amber-100/80">
              {BACKUP_LABELS.restoreWarning} ({formatNumber(target.customers)} عميل ·{' '}
              {formatNumber(target.attachments)} مستند)
            </p>
            <Field
              label={BACKUP_LABELS.restoreConfirm}
              htmlFor="restore-confirmation"
              className="mt-3"
            >
              <input
                id="restore-confirmation"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                className={`${inputClass} font-mono`}
                dir="ltr"
                autoComplete="off"
                placeholder={target.set_name}
              />
            </Field>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                disabled={busy || confirmation.trim() !== target.set_name}
                onClick={() => void start()}
              >
                {busy ? 'جارٍ البدء...' : BACKUP_LABELS.restoreStart}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setTarget(null)
                  setConfirmation('')
                }}
              >
                {BACKUP_LABELS.restoreCancel}
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      {overlay ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-v2-navy/70 p-4 backdrop-blur-sm">
          <Card className="w-full max-w-md p-5 text-center">
            <h2 className="font-serif text-xl font-bold text-v2-ink">
              {state?.status === 'success'
                ? BACKUP_LABELS.restoreSuccess
                : state?.status === 'failed'
                  ? BACKUP_LABELS.restoreFailed
                  : BACKUP_LABELS.restoreRunning}
            </h2>
            {state?.set_name ? (
              <p className="mt-1 font-mono text-xs text-v2-ink-3" dir="ltr">
                {state.set_name}
              </p>
            ) : null}
            {running ? (
              <>
                <p className="mt-3 text-sm text-v2-ink-2">
                  {STEPS[state?.step ?? ''] ?? state?.step ?? '...'}
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-v2-muted">
                  <div className="h-full w-1/2 animate-pulse rounded-full bg-v2-action" />
                </div>
              </>
            ) : null}
            {state?.message ? (
              <p className="mt-3 text-xs text-v2-ink-2">{state.message}</p>
            ) : null}
            {state?.safety_set ? (
              <p className="mt-2 text-xs text-v2-ink-3">
                نسخة الأمان: <span className="font-mono">{state.safety_set}</span>
              </p>
            ) : null}
            {state?.status === 'success' ? (
              <>
                <p className="mt-3 text-xs text-v2-ink-3">{BACKUP_LABELS.restoreLoginHint}</p>
                <Button className="mt-4" onClick={() => window.location.reload()}>
                  {BACKUP_LABELS.restoreReload}
                </Button>
              </>
            ) : null}
            {state?.status === 'failed' ? (
              <Button className="mt-4" variant="secondary" onClick={() => setOverlay(false)}>
                {BACKUP_LABELS.restoreCancel}
              </Button>
            ) : null}
          </Card>
        </div>
      ) : null}
    </>
  )
}
