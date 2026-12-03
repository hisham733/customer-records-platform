import { ImagePlus, Palette, RotateCcw, Save } from 'lucide-react'
import { useEffect, useState } from 'react'

import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import { Field, inputClass } from '../components/ui/Field'
import { APP_NAME } from '../lib/strings'
import { ApiError } from '../lib/api'
import { useBranding } from '../lib/branding'
import { resetBranding, saveBranding } from '../lib/brandingApi'
import { generateBrandingIcons, type GeneratedBrandingIcons } from '../lib/brandingIcons'
import {
  contrastRatio,
  deriveDarkAccent,
  LIGHT_SURFACE,
  readableContrast,
  validateAccent,
} from '../lib/color'
import { useDialog } from '../lib/dialog'

const PRESETS = ['#a84a26', '#8c5a2b', '#5f6b35', '#3f6b5a', '#7a3e48', '#2f4f6f']

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const errors = error.context.errors
    if (Array.isArray(errors) && errors.length > 0) {
      const first = errors[0] as { message?: string; code?: string }
      return first.message ?? first.code ?? error.message
    }
    return error.message
  }
  return error instanceof Error ? error.message : 'تعذر حفظ المظهر.'
}

export default function BrandingPage() {
  const { branding, applyBranding, refresh } = useBranding()
  const { confirm, toast } = useDialog()
  const [accent, setAccent] = useState(branding.accent_color)
  const [logo, setLogo] = useState<GeneratedBrandingIcons | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (preview) {
        URL.revokeObjectURL(preview)
      }
    }
  }, [preview])

  const localError = validateAccent(accent)
  const darkAccent = /^#[0-9a-f]{6}$/i.test(accent) ? deriveDarkAccent(accent) : '#be775c'
  const lightContrast = /^#[0-9a-f]{6}$/i.test(accent)
    ? contrastRatio(accent, LIGHT_SURFACE)
    : 0
  const accentText = /^#[0-9a-f]{6}$/i.test(accent) ? readableContrast(accent) : '#fff9f0'

  async function handleLogo(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const generated = await generateBrandingIcons(file)
      if (preview) {
        URL.revokeObjectURL(preview)
      }
      setLogo(generated)
      setPreview(URL.createObjectURL(generated.logo))
    } catch (caught) {
      setError(describeError(caught))
    }
  }

  async function handleSave() {
    if (localError) {
      setError(localError)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const form = new FormData()
      form.append('accent_color', accent.trim().toLowerCase())
      if (logo) {
        form.append('logo', logo.logo)
        form.append('icon_180', logo.icons['180'])
        form.append('icon_192', logo.icons['192'])
        form.append('icon_512', logo.icons['512'])
        form.append('icon_maskable_512', logo.icons.maskable)
      }
      const saved = await saveBranding(form)
      applyBranding(saved)
      setAccent(saved.accent_color)
      setLogo(null)
      if (preview) {
        URL.revokeObjectURL(preview)
        setPreview(null)
      }
      toast('تم حفظ المظهر. تُحدَّث الجلسات الأخرى خلال ثوانٍ.')
    } catch (caught) {
      setError(describeError(caught))
    } finally {
      setBusy(false)
    }
  }

  async function handleReset() {
    const ok = await confirm({
      title: 'استعادة المظهر',
      description: 'استعادة لون التمييز والشعار الافتراضيين لكل المستخدمين؟',
      confirmLabel: 'استعادة المظهر',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      await resetBranding()
      await refresh()
      setAccent('#a84a26')
      setLogo(null)
      if (preview) {
        URL.revokeObjectURL(preview)
        setPreview(null)
      }
      toast('تمت استعادة المظهر الافتراضي.')
    } catch (caught) {
      setError(describeError(caught))
    } finally {
      setBusy(false)
    }
  }

  const shownLogo = preview ?? branding.logo_url

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-v2-ink">
            المظهر
          </h1>
          <p className="text-sm text-v2-ink-2">
            اختر لون تمييز المكتب والشعار. يرى الجميع التغيير خلال ثوانٍ.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => void handleReset()} disabled={busy}>
            <RotateCcw className="h-4 w-4" />
            استعادة
          </Button>
          <Button onClick={() => void handleSave()} disabled={busy || Boolean(localError)}>
            <Save className="h-4 w-4" />
            {busy ? 'جارٍ الحفظ...' : 'حفظ المظهر'}
          </Button>
        </div>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-brand" />
            <h2 className="font-semibold text-v2-ink">لون التمييز</h2>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-label={`استخدم ${preset}`}
                onClick={() => setAccent(preset)}
                className={`h-10 w-10 rounded-full border-2 ${
                  accent.toLowerCase() === preset ? 'border-v2-ink' : 'border-transparent'
                }`}
                style={{ backgroundColor: preset }}
              />
            ))}
          </div>
          <div className="mt-4 flex items-end gap-2">
            <Field label="قيمة اللون" htmlFor="accent-color" error={localError}>
              <input
                id="accent-color"
                value={accent}
                onChange={(event) => setAccent(event.target.value)}
                maxLength={7}
                className={inputClass}
              />
            </Field>
            <input
              type="color"
              aria-label="اختر لون التمييز"
              value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : '#a84a26'}
              onChange={(event) => setAccent(event.target.value)}
              className="mb-1 h-11 w-14 cursor-pointer rounded-xl border border-v2-line bg-v2-card dark:border-v2-line dark:bg-v2-muted"
            />
          </div>
          <p className="mt-2 text-xs text-v2-ink-3">
            التباين الفاتح {lightContrast.toFixed(2)}:1. النسخة الداكنة {darkAccent}.
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <ImagePlus className="h-4 w-4 text-brand" />
            <h2 className="font-semibold text-v2-ink">الشعار</h2>
          </div>
          <div className="mt-3 flex items-center gap-4">
            <img
              src={shownLogo}
              alt="الشعار الحالي"
              className="h-16 w-16 rounded-2xl object-cover shadow-v2-sm"
            />
            <div className="text-sm text-v2-ink-2">
              <p>PNG أو JPEG أو SVG. حتى 2 م.ب.</p>
              <p className="mt-1 text-xs">
                {logo ? 'تم توليد أيقونات جديدة بـ 180 و192 و512 وقابلة للقص.' : 'الشعار الحالي فعّال.'}
              </p>
            </div>
          </div>
          <Field label="رفع شعار" htmlFor="logo-file" className="mt-4">
            <input
              id="logo-file"
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              onChange={(event) => void handleLogo(event.target.files?.[0])}
              className="mt-1 block w-full text-sm text-v2-ink-2 file:ms-3 file:rounded-xl file:border-0 file:bg-v2-muted file:px-3 file:py-2 file:text-sm file:font-medium file:text-v2-ink dark:text-v2-ink-3 dark:file:bg-v2-muted dark:file:text-v2-ink"
            />
          </Field>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="font-serif text-xl font-bold text-v2-ink">معاينة</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div
            className="rounded-2xl border border-v2-line p-4"
            style={{ backgroundColor: LIGHT_SURFACE }}
          >
            <div className="flex items-center gap-3">
              <img src={shownLogo} alt="" className="h-10 w-10 rounded-xl object-cover" />
              <span className="font-serif text-lg" style={{ color: '#2b2622' }}>
                {APP_NAME}
              </span>
            </div>
            <button
              type="button"
              className="mt-4 rounded-xl px-4 py-3 text-sm font-medium"
              style={{ backgroundColor: accent, color: accentText }}
            >
              إجراء أساسي
            </button>
          </div>
          <div
            className="rounded-2xl border border-v2-line p-4"
            style={{ backgroundColor: darkAccent, color: '#fff9f0' }}
          >
            <div className="flex items-center gap-3">
              <img src={shownLogo} alt="" className="h-10 w-10 rounded-xl object-cover" />
              <span className="font-serif text-lg">{APP_NAME}</span>
            </div>
            <button
              type="button"
              className="mt-4 rounded-xl px-4 py-3 text-sm font-medium"
              style={{ backgroundColor: darkAccent, color: readableContrast(darkAccent) }}
            >
              إجراء أساسي
            </button>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="font-semibold text-v2-ink">أيقونة الشاشة الرئيسية</h2>
        <p className="mt-1 text-sm text-v2-ink-2">
          يصبح الشعار المرفوع أيقونة الشاشة الرئيسية. تثبّت الهواتف الأيقونة وقت التثبيت، لذا بعد تغيير الشعار
          يجب إزالة التطبيق وإعادة إضافته في كل جهاز مثبّت لعرض الأيقونة الجديدة. داخل التطبيق يتحدّث الشعار خلال ثوانٍ.
        </p>
      </Card>
    </div>
  )
}
