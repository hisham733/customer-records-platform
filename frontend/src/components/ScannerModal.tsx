import { ArrowDown, ArrowUp, Camera, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { uploadAttachments } from '../lib/attachments'
import { useSettings } from '../lib/settings'
import { assemblePdf, renderPageToJpeg, ScanTooLargeError } from '../lib/pdf'
import { detectCropFromCanvas, detectCropFromDataUrl } from '../lib/scanImage'
import {
  appendPage,
  canSave,
  movePage,
  newScanPage,
  removePage,
  updatePage,
  type ScanPage,
} from '../lib/scanner'
import Button from './ui/Button'
import CropEditor from './CropEditor'

export default function ScannerModal({
  customerId,
  onClose,
  onSaved,
}: {
  customerId: string
  onClose: () => void
  onSaved: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [pages, setPages] = useState<ScanPage[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [label, setLabel] = useState('مستند ممسوح')
  const [error, setError] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [cropping, setCropping] = useState(false)
  const { settings } = useSettings()

  const secure = typeof window !== 'undefined' && window.isSecureContext

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  useEffect(() => {
    if (!secure) {
      setCameraError('يحتاج الوصول إلى الكاميرا إلى عنوان النظام الآمن (HTTPS).')
      return
    }
    let cancelled = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current !== null) {
          videoRef.current.srcObject = stream
          void videoRef.current.play()
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('رُفض الوصول إلى الكاميرا أو لا توجد كاميرا على هذا الجهاز.')
        }
      })
    return () => {
      cancelled = true
      stopCamera()
    }
  }, [secure, stopCamera])

  function capture() {
    const video = videoRef.current
    if (video === null || video.videoWidth === 0) {
      setError('الكاميرا غير جاهزة بعد.')
      return
    }
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (context === null) {
      setError('تعذر على المتصفح التقاط هذه الصفحة.')
      return
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9)
    const page = {
      ...newScanPage(
        `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        dataUrl,
        canvas.width,
        canvas.height,
      ),
      crop: detectCropFromCanvas(canvas),
    }
    setPages((current) => appendPage(current, page))
    setSelectedId(page.id)
    setError(null)
  }

  const selected = pages.find((page) => page.id === selectedId) ?? pages[0] ?? null

  async function save() {
    if (!canSave(pages)) {
      setError('التقط صفحة واحدة على الأقل قبل الحفظ.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const images = []
      for (const page of pages) {
        images.push(await renderPageToJpeg(page.dataUrl, page.crop, page.enhance))
      }
      const blob = await assemblePdf(images, settings.max_file_size_bytes)
      const file = new File([blob], `scan-${Date.now()}.pdf`, { type: 'application/pdf' })
      const batch = await uploadAttachments(customerId, [file], label, 'camera_scan')
      if (batch.stored_count === 0) {
        setError(batch.results[0]?.detail ?? 'تعذر حفظ المسح.')
        return
      }
      onSaved()
      onClose()
    } catch (caught) {
      if (caught instanceof ScanTooLargeError) {
        setError('ملف PDF أكبر من 30 م.ب. احذف صفحات أو قلّل العدد وحاول مرة أخرى.')
      } else {
        setError(caught instanceof Error ? caught.message : 'تعذر حفظ المسح.')
      }
    } finally {
      setSaving(false)
    }
  }

  async function autoCrop() {
    if (selected === null) return
    setCropping(true)
    try {
      const crop = await detectCropFromDataUrl(selected.dataUrl)
      setPages((current) => updatePage(current, selected.id, { crop }))
    } finally {
      setCropping(false)
    }
  }

  function close() {
    stopCamera()
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-v2-navy text-v2-on-navy">
      <header className="safe-top flex items-start justify-between gap-3 px-4 py-3">
        <div>
          <h2 className="font-serif text-lg font-semibold">مسح مستند</h2>
          <p className="text-xs text-v2-on-navy/60">
            {pages.length === 0
              ? 'التقط صفحة أو أكثر ثم احفظها في ملف PDF واحد.'
              : `${pages.length} صفحة جاهزة`}
          </p>
        </div>
        <button
          type="button"
          aria-label="إغلاق الماسح"
          onClick={close}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-v2-on-navy/10 text-v2-on-navy hover:bg-v2-on-navy/20"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        {cameraError ? (
          <div className="rounded-2xl bg-amber-500/15 p-4 text-sm text-amber-200">{cameraError}</div>
        ) : (
          <div className="relative overflow-hidden rounded-2xl bg-black">
            <video
              ref={videoRef}
              muted
              playsInline
              className="max-h-[52dvh] w-full object-contain"
            />
            <div className="absolute inset-x-0 bottom-4 flex justify-center">
              <button
                type="button"
                onClick={capture}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-v2-on-navy px-5 text-sm font-semibold text-v2-navy shadow-v2-md"
              >
                <Camera className="h-5 w-5" />
                التقاط صفحة
              </button>
            </div>
          </div>
        )}

        {pages.length > 0 ? (
          <div className="mt-4">
            <p className="text-sm font-medium">الصفحات ({pages.length})</p>
            <ol className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {pages.map((page, index) => (
                <li key={page.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(page.id)}
                    className={`block w-full overflow-hidden rounded-xl border-2 ${
                      page.id === selected?.id ? 'border-brand' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={page.dataUrl}
                      alt={`صفحة ${index + 1}`}
                      className="h-24 w-full object-cover"
                    />
                  </button>
                </li>
              ))}
            </ol>

            {selected ? (
              <div className="mt-3 rounded-2xl border border-v2-on-navy/15 p-3">
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selected.enhance}
                      onChange={(event) =>
                        setPages((current) =>
                          updatePage(current, selected.id, { enhance: event.target.checked }),
                        )
                      }
                      className="h-4 w-4 rounded border-white/30 text-brand"
                    />
                    توضيح الصورة (أبيض وحاد)
                  </label>
                  <button
                    type="button"
                    disabled={cropping}
                    className="inline-flex items-center gap-1 underline disabled:opacity-60"
                    onClick={() => void autoCrop()}
                  >
                    {cropping ? 'جارٍ اكتشاف الورقة...' : 'قص تلقائي'}
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 underline"
                    onClick={() => setPages((current) => movePage(current, selected.id, -1))}
                  >
                    <ArrowUp className="h-4 w-4" />
                    تحريك لأعلى
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 underline"
                    onClick={() => setPages((current) => movePage(current, selected.id, 1))}
                  >
                    <ArrowDown className="h-4 w-4" />
                    تحريك لأسفل
                  </button>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-rose-300 underline"
                    onClick={() => {
                      setPages((current) => removePage(current, selected.id))
                      setSelectedId(null)
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                    حذف الصفحة
                  </button>
                </div>
                <CropEditor
                  imageUrl={selected.dataUrl}
                  crop={selected.crop}
                  onChange={(crop) =>
                    setPages((current) => updatePage(current, selected.id, { crop }))
                  }
                />
                <p className="mt-2 text-[11px] text-v2-on-navy/60">
                  يُكتشف إطار الورقة تلقائياً عند التصوير؛ اسحب الإطار لتعديله. خيار «توضيح الصورة» يجعل
                  الورقة بيضاء ويحدّ النص.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        <label className="mt-4 block text-sm">
          <span className="text-v2-on-navy/80">التسمية</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            maxLength={100}
            className="mt-1 w-full rounded-xl border border-v2-on-navy/20 bg-v2-on-navy/10 px-3 py-3 text-base text-v2-on-navy placeholder:text-v2-on-navy/40 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
        </label>

        {error ? (
          <p role="alert" className="mt-3 rounded-xl bg-rose-500/15 p-3 text-sm text-rose-200">
            {error}
          </p>
        ) : null}
      </div>

      <div className="safe-bottom border-t border-v2-on-navy/15 bg-v2-navy p-4">
        <Button
          fullWidth
          size="lg"
          variant="secondary"
          disabled={saving || pages.length === 0}
          onClick={() => void save()}
        >
          {saving ? 'جارٍ حفظ المسح...' : 'حفظ في PDF واحد'}
        </Button>
      </div>
    </div>
  )
}
