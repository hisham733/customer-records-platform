import { useEffect, useState, type FormEvent } from 'react'

import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { Field, inputClass } from '../components/ui/Field'
import { ApiError } from '../lib/api'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { FILE_EXTENSIONS } from '../lib/fileTypes'
import { useSettings } from '../lib/settings'
import {
  getAdminSettings,
  saveSettings,
  type AdminSettings,
  type SettingsUpdate,
} from '../lib/settingsApi'
import { SETTINGS_LABELS } from '../lib/strings'

const EMPTY_FORM: SettingsUpdate = {
  app_name: '',
  app_short_name: '',
  allowed_extensions: [],
  max_file_size_mb: 30,
}

export default function SettingsPage() {
  const { applySettings } = useSettings()
  const { toast } = useDialog()
  const [form, setForm] = useState<SettingsUpdate>(EMPTY_FORM)
  const [initial, setInitial] = useState<AdminSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [savedNameChanged, setSavedNameChanged] = useState(false)

  useEffect(() => {
    let active = true
    getAdminSettings()
      .then((settings) => {
        if (!active) return
        setInitial(settings)
        setForm({
          app_name: settings.app_name,
          app_short_name: settings.app_short_name,
          allowed_extensions: [...settings.allowed_extensions],
          max_file_size_mb: settings.max_file_size_mb,
        })
        applySettings(settings)
      })
      .catch((caught) => {
        if (active) setError(errorMessage(caught, 'تعذر تحميل الإعدادات.'))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [applySettings])

  function toggleExtension(extension: string) {
    setForm((current) => ({
      ...current,
      allowed_extensions: current.allowed_extensions.includes(extension)
        ? current.allowed_extensions.filter((value) => value !== extension)
        : [...current.allowed_extensions, extension],
    }))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setFieldErrors({})
    try {
      const saved = await saveSettings({
        ...form,
        app_name: form.app_name.trim(),
        app_short_name: form.app_short_name.trim(),
      })
      if (
        initial !== null &&
        (initial.app_name !== saved.app_name || initial.app_short_name !== saved.app_short_name)
      ) {
        setSavedNameChanged(true)
      }
      setInitial(saved)
      setForm({
        app_name: saved.app_name,
        app_short_name: saved.app_short_name,
        allowed_extensions: [...saved.allowed_extensions],
        max_file_size_mb: saved.max_file_size_mb,
      })
      applySettings(saved)
      toast(SETTINGS_LABELS.saved)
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
      setError(errorMessage(caught, 'تعذر حفظ الإعدادات.'))
    } finally {
      setBusy(false)
    }
  }

  const nameChanged =
    initial !== null &&
    (initial.app_name !== form.app_name.trim() || initial.app_short_name !== form.app_short_name.trim())

  if (loading) {
    return <p className="py-8 text-center text-sm text-v2-ink-3">جارٍ تحميل الإعدادات...</p>
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">
          {SETTINGS_LABELS.title}
        </h1>
        <p className="text-sm text-v2-ink-2">
          إدارة اسم التطبيق وسياسة المستندات لكل المكتب.
        </p>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {nameChanged || savedNameChanged ? (
        <p
          role="note"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
        >
          {SETTINGS_LABELS.warning}
        </p>
      ) : null}

      <Card className="p-5">
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={SETTINGS_LABELS.appName}
              htmlFor="settings-app-name"
              error={fieldErrors.app_name}
              hint={`${form.app_name.length}/60`}
            >
              <input
                id="settings-app-name"
                value={form.app_name}
                onChange={(event) => setForm((current) => ({ ...current, app_name: event.target.value }))}
                maxLength={60}
                required
                className={inputClass}
              />
            </Field>
            <Field
              label={SETTINGS_LABELS.shortName}
              htmlFor="settings-short-name"
              error={fieldErrors.app_short_name}
              hint={`${form.app_short_name.length}/15`}
            >
              <input
                id="settings-short-name"
                value={form.app_short_name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, app_short_name: event.target.value }))
                }
                maxLength={15}
                required
                className={inputClass}
              />
            </Field>
          </div>

          <fieldset>
            <legend className="font-medium text-v2-ink">
              {SETTINGS_LABELS.allowedTypes}
            </legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {FILE_EXTENSIONS.map((item) => (
                <label key={item.value} className="flex min-h-[44px] items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.allowed_extensions.includes(item.value)}
                    onChange={() => toggleExtension(item.value)}
                    className="h-4 w-4 rounded border-v2-line text-brand focus:ring-brand"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
            {fieldErrors.allowed_extensions ? (
              <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">
                {fieldErrors.allowed_extensions}
              </p>
            ) : null}
          </fieldset>

          <Field
            label={SETTINGS_LABELS.maxSize}
            htmlFor="settings-max-size"
            error={fieldErrors.max_file_size_mb}
            hint="من 1 إلى 30 م.ب، والحد الأقصى الثابت 30 م.ب."
          >
            <input
              id="settings-max-size"
              type="number"
              min={1}
              max={30}
              step={1}
              value={form.max_file_size_mb}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  max_file_size_mb: Number(event.target.value),
                }))
              }
              required
              className={inputClass}
            />
          </Field>

          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ الحفظ...' : SETTINGS_LABELS.save}
          </Button>
        </form>
      </Card>
    </div>
  )
}
