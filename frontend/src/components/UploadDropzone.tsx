import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  UploadCloud,
  X,
} from 'lucide-react'
import { useRef, useState, type DragEvent, type FormEvent } from 'react'

import { uploadFileWithProgress } from '../lib/attachments'
import { errorMessage } from '../lib/errorMessages'
import { acceptFor } from '../lib/fileTypes'
import { formatBytes } from '../lib/format'
import { useDialog } from '../lib/dialog'
import { useSettings } from '../lib/settings'
import { Badge, Button, Field, Input, Progress } from '../v2/kit'

type FileStatus = 'pending' | 'uploading' | 'stored' | 'rejected'

interface QueuedFile {
  id: string
  file: File
  percent: number
  status: FileStatus
  detail?: string
}

const MAX_FILES = 20

export default function UploadDropzone({
  customerId,
  onUploaded,
}: {
  customerId: string
  onUploaded: () => void
}) {
  const [files, setFiles] = useState<QueuedFile[]>([])
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const { settings } = useSettings()
  const { toast } = useDialog()

  function addFiles(incoming: FileList | File[] | null) {
    if (!incoming) return
    const list = Array.from(incoming)
    setFiles((current) => {
      const room = Math.max(0, MAX_FILES - current.length)
      const next = list.slice(0, room).map((file, index) => ({
        id: `${Date.now()}-${index}-${file.name}`,
        file,
        percent: 0,
        status: 'pending' as FileStatus,
      }))
      return [...current, ...next]
    })
    setError(null)
  }

  function removeFile(id: string) {
    setFiles((current) => current.filter((item) => item.id !== id))
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer.files)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const pending = files.filter((item) => item.status === 'pending' || item.status === 'rejected')
    if (pending.length === 0) {
      setError('اختر ملفاً واحداً على الأقل.')
      return
    }
    setBusy(true)
    setError(null)
    let stored = 0

    for (const item of pending) {
      setFiles((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, status: 'uploading', percent: 0, detail: undefined } : entry,
        ),
      )
      try {
        const result = await uploadFileWithProgress(
          customerId,
          item.file,
          label,
          'upload',
          (percent) => {
            setFiles((current) =>
              current.map((entry) => (entry.id === item.id ? { ...entry, percent } : entry)),
            )
          },
        )
        if (result.status === 'stored') {
          stored += 1
        }
        setFiles((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  percent: 100,
                  status: result.status === 'stored' ? 'stored' : 'rejected',
                  detail: result.detail,
                }
              : entry,
          ),
        )
      } catch (caught) {
        setFiles((current) =>
          current.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: 'rejected', detail: errorMessage(caught, 'تعذر رفع الملف.') }
              : entry,
          ),
        )
      }
    }

    setBusy(false)
    if (stored > 0) {
      toast(stored === 1 ? 'تم رفع المستند.' : `تم رفع ${stored} مستندات.`, 'success')
      setFiles((current) => current.filter((entry) => entry.status !== 'stored'))
      setLabel('')
      onUploaded()
    } else {
      setError('لم يتم رفع أي ملف. راجع الرسائل أدناه.')
    }
  }

  return (
    <div className="mt-4">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed p-5 text-center transition duration-150 ${
            dragging
              ? 'border-v2-action bg-v2-action/5'
              : 'border-v2-line bg-v2-card'
          }`}
        >
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-v2-green-soft text-v2-green">
            <UploadCloud className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="mt-3 font-serif text-lg font-bold text-v2-ink">
            اسحب الملفات هنا أو اختر ملفاً
          </p>
          <p className="mt-1 text-xs text-v2-ink-3">
            {settings.allowed_extensions
              .map((extension) => extension.replace('.', '').toUpperCase())
              .join('، ')}{' '}
            · حتى {settings.max_file_size_mb} م.ب لكل ملف
          </p>
          <input
            ref={inputRef}
            id="upload-files"
            aria-label="الملفات"
            type="file"
            multiple
            accept={acceptFor(settings.allowed_extensions)}
            onChange={(event) => {
              addFiles(event.target.files)
              event.target.value = ''
            }}
            className="sr-only"
          />
          <Button
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() => inputRef.current?.click()}
          >
            اختيار ملفات
          </Button>
        </div>

        {files.length > 0 ? (
          <ul className="space-y-2">
            {files.map((item) => (
              <li
                key={item.id}
                className="rounded-lg border border-v2-line bg-v2-card p-3"
              >
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-v2-ink-3" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-v2-ink">{item.file.name}</p>
                      <span className="text-[11px] text-v2-ink-3">{formatBytes(item.file.size)}</span>
                      {item.status === 'stored' ? <Badge tone="success">تم الرفع</Badge> : null}
                      {item.status === 'rejected' ? <Badge tone="danger">مرفوض</Badge> : null}
                      {item.status === 'uploading' ? (
                        <Badge tone="navy">{item.percent}%</Badge>
                      ) : null}
                    </div>
                    {item.status === 'uploading' || item.status === 'pending' ? (
                      <Progress value={item.percent} className="mt-2" />
                    ) : null}
                    {item.detail ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-v2-danger">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        {item.detail}
                      </p>
                    ) : null}
                    {item.status === 'stored' ? (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-v2-green">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        تم الحفظ في السجل
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label={`إزالة ${item.file.name}`}
                    disabled={busy || item.status === 'uploading'}
                    onClick={() => removeFile(item.id)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-v2-ink-3 transition hover:bg-v2-muted hover:text-v2-ink disabled:opacity-50"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        <Field label="التسمية (اختياري)" htmlFor="upload-label">
          <Input
            id="upload-label"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            maxLength={100}
          />
        </Field>

        {error ? (
          <p role="alert" className="rounded-[10px] border border-v2-danger/20 bg-v2-danger/10 p-3 text-sm font-medium text-v2-danger">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={busy || files.length === 0} loading={busy}>
          {busy ? 'جارٍ الرفع...' : `رفع ${files.length > 0 ? files.length : ''}`}
        </Button>
      </form>
    </div>
  )
}
