import {
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  GitMerge,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

import {
  absolutePublicUrl,
  canShareFile,
  deleteAttachment,
  downloadUrl,
  fetchAttachmentFile,
  listAttachments,
  recordAttachmentShare,
  type Attachment,
} from '../lib/attachments'
import { useCan } from '../lib/auth'
import { cn } from '../lib/cn'
import { useDialog } from '../lib/dialog'
import { ATTACHMENT_MERGING_ENABLED } from '../lib/features'
import { errorMessage } from '../lib/errorMessages'
import { formatBytes, formatDateTime } from '../lib/format'
import { mergeAttachments } from '../lib/merge'
import { COMMON } from '../lib/strings'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Segmented,
} from '../v2/kit'

const MERGE_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'])

function sourceTypeLabel(sourceType: string): string {
  if (sourceType === 'camera_scan') return 'مسح بالكاميرا'
  if (sourceType === 'excel_import') return 'استيراد'
  if (sourceType === 'merge') return 'مدمج'
  return 'تحميل'
}

function extensionOf(filename: string): string {
  const parts = filename.split('.')
  return parts.length > 1 ? (parts[parts.length - 1] ?? '').toUpperCase() : 'FILE'
}

function AttachmentThumb({ attachment }: { attachment: Attachment }) {
  const [failed, setFailed] = useState(false)
  const isImage = attachment.mime_type.startsWith('image/')
  const isPdf = attachment.mime_type === 'application/pdf'
  const Icon = isImage ? ImageIcon : isPdf ? FileText : FileSpreadsheet
  const gradient = isImage
    ? 'from-v2-green-soft via-v2-muted to-v2-card text-v2-green'
    : isPdf
      ? 'from-v2-muted via-v2-card to-v2-page text-v2-action'
      : 'from-v2-muted via-v2-card to-v2-green-soft text-v2-green'

  return (
    <div className={`relative flex h-32 items-center justify-center overflow-hidden bg-gradient-to-br ${gradient}`}>
      {isImage && !failed ? (
        <img
          src={downloadUrl(attachment.id)}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Icon className="h-10 w-10 opacity-80" aria-hidden="true" />
      )}
      <Badge tone="neutral" className="absolute start-2 top-2 bg-v2-card/90">
        {extensionOf(attachment.original_filename)}
      </Badge>
    </div>
  )
}

function CompactThumb({ attachment }: { attachment: Attachment }) {
  const [failed, setFailed] = useState(false)
  const isPdf = attachment.mime_type === 'application/pdf'
  if (attachment.mime_type.startsWith('image/') && !failed) {
    return (
      <img
        src={downloadUrl(attachment.id)}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover"
        onError={() => setFailed(true)}
      />
    )
  }
  const Icon = isPdf ? FileText : FileSpreadsheet
  return (
    <span className="flex h-full w-full items-center justify-center text-v2-action">
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  )
}

function IconAction({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 w-9 items-center justify-center rounded-lg text-v2-ink-2 transition duration-150 hover:bg-v2-muted disabled:opacity-50',
        danger && 'text-v2-danger hover:bg-v2-danger/10',
      )}
    >
      {children}
    </button>
  )
}

function PreviewModal({
  attachment,
  onClose,
}: {
  attachment: Attachment
  onClose: () => void
}) {
  const isImage = attachment.mime_type.startsWith('image/')
  const isPdf = attachment.mime_type === 'application/pdf'

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`معاينة ${attachment.original_filename}`}
      onClick={onClose}
      className="fixed inset-0 z-[70] flex flex-col bg-v2-navy/70 p-3 backdrop-blur"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="mx-auto flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-v2-line bg-v2-card shadow-v2-lg"
      >
        <div className="flex items-center justify-between gap-2 border-b border-v2-line p-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-v2-ink">
              {attachment.label ?? attachment.original_filename}
            </p>
            <p className="truncate text-[11px] text-v2-ink-3">
              {attachment.original_filename} · {formatBytes(attachment.file_size_bytes)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <a
              href={downloadUrl(attachment.id)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-v2-action hover:bg-v2-muted"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              تحميل
            </a>
            <button
              type="button"
              aria-label="إغلاق المعاينة"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-v2-ink-2 hover:bg-v2-muted hover:text-v2-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-auto bg-v2-page p-3">
          {isImage ? (
            <img
              src={downloadUrl(attachment.id)}
              alt={attachment.original_filename}
              className="mx-auto max-h-full w-auto rounded-lg object-contain"
            />
          ) : isPdf ? (
            <iframe
              src={downloadUrl(attachment.id)}
              title={attachment.original_filename}
              className="h-full min-h-[70vh] w-full rounded-lg border-0 bg-white"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <FileSpreadsheet className="h-10 w-10 text-v2-action" aria-hidden="true" />
              <p className="text-sm text-v2-ink-2">لا تتوفر معاينة لهذا النوع.</p>
              <a
                href={downloadUrl(attachment.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-[10px] bg-v2-action px-4 text-sm font-semibold text-v2-on-action"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                تحميل الملف
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AttachmentList({
  customerId,
  canDelete,
  refreshKey,
  onChanged,
}: {
  customerId: string
  canDelete: boolean
  refreshKey?: number
  onChanged?: () => void
}) {
  const can = useCan()
  const { confirm } = useDialog()
  const [items, setItems] = useState<Attachment[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [mergeLabel, setMergeLabel] = useState('مستند مدمج')
  const [mergeBusy, setMergeBusy] = useState(false)
  const [mergeError, setMergeError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [shareError, setShareError] = useState<string | null>(null)
  const [shareBusyId, setShareBusyId] = useState<string | null>(null)
  const shareCache = useRef<{ id: string; file: File } | null>(null)
  const [view, setView] = useState<'grid' | 'list'>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 639px)').matches
      ? 'list'
      : 'grid',
  )
  const [preview, setPreview] = useState<Attachment | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'pdf' | 'image' | 'scan'>('all')

  const canMerge =
    ATTACHMENT_MERGING_ENABLED &&
    can('attachments.merge') &&
    can('attachments.view') &&
    can('attachments.upload') &&
    can('attachments.delete')

  const load = useCallback(async () => {
    try {
      setItems(await listAttachments(customerId))
      setError(null)
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تحميل المستندات.'))
    }
  }, [customerId])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  useEffect(() => {
    shareCache.current = null
  }, [customerId])

  async function prefetchFile(attachment: Attachment) {
    if (shareCache.current?.id === attachment.id) return
    try {
      const file = await fetchAttachmentFile(attachment)
      if (shareCache.current?.id !== attachment.id) {
        shareCache.current = { id: attachment.id, file }
      }
    } catch {
      // The share action retries and reports the error to the user.
    }
  }

  function openPreview(attachment: Attachment) {
    setPreview(attachment)
    void prefetchFile(attachment)
  }

  function saveFile(file: File) {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function handleShare(attachment: Attachment) {
    setShareBusyId(attachment.id)
    setShareError(null)
    setNotice(null)
    try {
      let file =
        shareCache.current?.id === attachment.id ? shareCache.current.file : null
      if (!file) {
        file = await fetchAttachmentFile(attachment)
        shareCache.current = { id: attachment.id, file }
      }
      if (!canShareFile(file)) {
        saveFile(file)
        setNotice(COMMON.shareSaved)
        return
      }
      try {
        await navigator.share({
          files: [file],
          title: attachment.label ?? attachment.original_filename,
        })
        void recordAttachmentShare(attachment.id, 'shared').catch(() => undefined)
        if (attachment.mime_type.startsWith('image/')) {
          setNotice(COMMON.shareImageHint)
        }
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          void recordAttachmentShare(attachment.id, 'cancelled').catch(() => undefined)
          return
        }
        if (caught instanceof DOMException && caught.name === 'NotAllowedError') {
          setNotice(COMMON.shareRetry)
          return
        }
        throw caught
      }
    } catch (caught) {
      setShareError(errorMessage(caught, COMMON.shareFailed))
    } finally {
      setShareBusyId(null)
    }
  }

  async function handleDelete(attachment: Attachment) {
    const ok = await confirm({
      title: 'حذف المستند',
      description: `حذف ${attachment.original_filename}؟ لا يمكن التراجع عن هذا الإجراء.`,
      confirmLabel: 'حذف المستند',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await deleteAttachment(attachment.id)
      await load()
      onChanged?.()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر حذف المستند.'))
    } finally {
      setBusy(false)
    }
  }

  function startSelecting() {
    setSelecting(true)
    setSelectedIds([])
    setMergeError(null)
    setNotice(null)
    setMergeLabel('مستند مدمج')
  }

  function cancelSelecting() {
    setSelecting(false)
    setSelectedIds([])
    setMergeError(null)
  }

  function toggleSelected(attachment: Attachment) {
    if (!MERGE_MIMES.has(attachment.mime_type.toLowerCase())) return
    setSelectedIds((current) =>
      current.includes(attachment.id)
        ? current.filter((id) => id !== attachment.id)
        : [...current, attachment.id],
    )
  }

  function moveSelected(index: number, direction: -1 | 1) {
    setSelectedIds((current) => {
      const target = index + direction
      if (target < 0 || target >= current.length) return current
      const next = [...current]
      const swap = next[index]
      if (swap === undefined) return current
      const other = next[target]
      if (other === undefined) return current
      next[index] = other
      next[target] = swap
      return next
    })
  }

  async function handleMerge() {
    if (selectedIds.length < 2) {
      setMergeError('اختر مستندين على الأقل للدمج.')
      return
    }
    const ok = await confirm({
      title: 'دمج المستندات',
      description:
        'سيتم إنشاء ملف PDF واحد وحذف المستندات الأصلية بعد الدمج. لا يمكن التراجع.',
      confirmLabel: 'دمج وحذف الأصل',
      destructive: true,
    })
    if (!ok) return
    setMergeBusy(true)
    setMergeError(null)
    try {
      const result = await mergeAttachments(customerId, selectedIds, mergeLabel.trim())
      setNotice(`تم إنشاء «${result.attachment.label ?? 'مستند مدمج'}» (${result.pages} صفحات) وحُذفت المستندات الأصلية.`)
      setSelecting(false)
      setSelectedIds([])
      await load()
      onChanged?.()
    } catch (caught) {
      setMergeError(errorMessage(caught, 'تعذر دمج المستندات. تحقق من النوع والحجم.'))
    } finally {
      setMergeBusy(false)
    }
  }

  if (error) {
    return (
      <p
        role="alert"
        className="mt-3 rounded-[10px] border border-v2-danger/20 bg-v2-danger/10 p-3 text-sm font-medium text-v2-danger"
      >
        {error}
      </p>
    )
  }

  if (items.length === 0) {
    return (
      <div className="mt-3">
        <EmptyState
          icon={FileText}
          title="لا توجد مستندات مرفقة بعد."
          description="ارفع أول مستند لهذا العميل ليظهر هنا."
        />
      </div>
    )
  }

  const selectedItems = selectedIds
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is Attachment => item !== undefined)

  const filtered = items.filter((item) => {
    const text = `${item.label ?? ''} ${item.original_filename}`.toLowerCase()
    if (query.trim() && !text.includes(query.trim().toLowerCase())) {
      return false
    }
    if (filter === 'pdf') return item.mime_type === 'application/pdf'
    if (filter === 'image') return item.mime_type.startsWith('image/')
    if (filter === 'scan') return item.source_type === 'camera_scan'
    return true
  })

  return (
    <div className="mt-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            ariaLabel="طريقة عرض المستندات"
            value={view}
            onChange={setView}
            options={[
              { value: 'grid', label: 'شبكة', icon: LayoutGrid },
              { value: 'list', label: 'قائمة', icon: List },
            ]}
          />
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['all', 'الكل'],
                ['pdf', 'PDF'],
                ['image', 'صور'],
                ['scan', 'ممسوح'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={
                  filter === value
                    ? 'inline-flex min-h-[30px] items-center rounded-md border border-v2-action bg-v2-action px-2 text-[10px] font-semibold text-v2-on-action'
                    : 'inline-flex min-h-[30px] items-center rounded-md border border-v2-line bg-v2-card px-2 text-[10px] font-semibold text-v2-ink-2 transition hover:bg-v2-muted'
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-v2-ink-3"
              aria-hidden="true"
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث في المستندات…"
              aria-label="بحث في المستندات"
              className="h-9 w-48 rounded-[10px] border border-v2-line bg-v2-card ps-8 pe-3 text-xs text-v2-ink placeholder:text-v2-ink-3 focus:border-v2-action focus:outline-none focus:ring-2 focus:ring-v2-action/20"
            />
          </div>
          {canMerge && items.length >= 2 ? (
            selecting ? (
              <Button type="button" variant="ghost" size="sm" onClick={cancelSelecting}>
                إلغاء الدمج
              </Button>
            ) : (
              <Button type="button" variant="secondary" size="sm" onClick={startSelecting}>
                <GitMerge className="h-4 w-4" aria-hidden="true" />
                دمج مستندات
              </Button>
            )
          ) : null}
        </div>
      </div>

      {selecting ? (
        <Card className="mb-3 p-4">
          <p className="text-sm font-semibold text-v2-ink">دمج المستندات في PDF واحد</p>
          <p className="mt-1 text-xs font-medium text-v2-danger">
            ستُحذف المستندات الأصلية بعد إنشاء الملف المدمج. لا يمكن التراجع.
          </p>
          {selectedItems.length > 0 ? (
            <ol className="mt-3 space-y-2">
              {selectedItems.map((attachment, index) => (
                <li key={attachment.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate text-v2-ink-2">
                    {index + 1}. {attachment.label ?? attachment.original_filename}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="تحريك لأعلى"
                    onClick={() => moveSelected(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label="تحريك لأسفل"
                    onClick={() => moveSelected(index, 1)}
                  >
                    ↓
                  </Button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-xs text-v2-ink-3">اختر المستندات من الشبكة أدناه.</p>
          )}

          <Field label="تسمية الملف" htmlFor="merge-label" className="mt-3">
            <Input
              id="merge-label"
              value={mergeLabel}
              onChange={(event) => setMergeLabel(event.target.value)}
              maxLength={100}
            />
          </Field>

          {mergeError ? (
            <p role="alert" className="mt-2 text-sm font-medium text-v2-danger">
              {mergeError}
            </p>
          ) : null}
          <Button
            type="button"
            className="mt-3"
            onClick={() => void handleMerge()}
            disabled={mergeBusy || selectedIds.length < 2}
          >
            <GitMerge className="h-4 w-4" aria-hidden="true" />
            {mergeBusy ? 'جارٍ الدمج...' : `دمج ${selectedIds.length} مستندات في PDF`}
          </Button>
        </Card>
      ) : notice ? (
        <p className="mb-3 rounded-lg border border-v2-green/20 bg-v2-green-soft p-2 text-xs font-medium text-v2-green">
          {notice}
        </p>
      ) : null}

      {!selecting && shareError ? (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-v2-danger/20 bg-v2-danger/10 p-2 text-xs font-medium text-v2-danger"
        >
          {shareError}
        </p>
      ) : null}

      <div className={view === 'grid' ? 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'space-y-2'}>
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-v2-line bg-v2-card p-6 text-center text-sm text-v2-ink-2">
            لا توجد نتائج مطابقة.
          </div>
        ) : (
          filtered.map((attachment) => {
          if (!selecting && view === 'list') {
            return (
              <div
                key={attachment.id}
                className="flex items-center gap-2 rounded-xl border border-v2-line bg-v2-card p-2"
              >
                <button
                  type="button"
                  onClick={() => openPreview(attachment)}
                  className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-v2-muted"
                  aria-label={`معاينة ${attachment.original_filename}`}
                >
                  <CompactThumb attachment={attachment} />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-v2-ink">
                    {attachment.label ?? attachment.original_filename}
                  </p>
                  <p className="truncate text-[11px] text-v2-ink-3">
                    {attachment.original_filename} · {formatBytes(attachment.file_size_bytes)} ·{' '}
                    {sourceTypeLabel(attachment.source_type)} ·{' '}
                    {formatDateTime(attachment.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <IconAction label={COMMON.open} onClick={() => openPreview(attachment)}>
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  </IconAction>
                  <IconAction
                    label={COMMON.share}
                    disabled={shareBusyId === attachment.id}
                    onClick={() => void handleShare(attachment)}
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                  </IconAction>
                  <IconAction
                    label={COMMON.copyLink}
                    onClick={() => {
                      void navigator.clipboard.writeText(
                        absolutePublicUrl(attachment.public_url),
                      )
                    }}
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </IconAction>
                  {canDelete ? (
                    <IconAction
                      label={COMMON.delete}
                      danger
                      disabled={busy}
                      onClick={() => void handleDelete(attachment)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </IconAction>
                  ) : null}
                </div>
              </div>
            )
          }
          const mergeable = MERGE_MIMES.has(attachment.mime_type.toLowerCase())
          return (
            <Card key={attachment.id} interactive={!selecting} className="overflow-hidden">
              {selecting ? (
                <label className="flex cursor-pointer items-center gap-2 border-b border-v2-line p-3 text-sm text-v2-ink-2">
                  <input
                    type="checkbox"
                    aria-label={`اختيار ${attachment.original_filename}`}
                    checked={selectedIds.includes(attachment.id)}
                    disabled={!mergeable}
                    onChange={() => toggleSelected(attachment)}
                    className="h-4 w-4 rounded border-v2-line accent-v2-action"
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {attachment.label ?? attachment.original_filename}
                  </span>
                  {!mergeable ? <Badge tone="neutral">غير مدعوم للدمج</Badge> : null}
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => openPreview(attachment)}
                  className="block w-full text-start"
                  aria-label={`معاينة ${attachment.original_filename}`}
                >
                  <AttachmentThumb attachment={attachment} />
                </button>
              )}

              <div className="p-3">
                <p className="truncate text-sm font-semibold text-v2-ink">
                  {attachment.label ?? attachment.original_filename}
                </p>
                <p className="mt-1 truncate text-[11px] text-v2-ink-3">
                  {attachment.original_filename} · {formatBytes(attachment.file_size_bytes)} ·{' '}
                  {sourceTypeLabel(attachment.source_type)} ·{' '}
                  {attachment.uploaded_by_name ?? COMMON.unknown} ·{' '}
                  {formatDateTime(attachment.created_at)}
                </p>
              </div>

              {!selecting ? (
                <div className="flex flex-wrap items-center gap-1 border-t border-v2-line p-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openPreview(attachment)}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    فتح
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(absolutePublicUrl(attachment.public_url))
                    }}
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    نسخ الرابط
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={shareBusyId === attachment.id}
                    onClick={() => void handleShare(attachment)}
                  >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    {shareBusyId === attachment.id ? COMMON.sharing : COMMON.share}
                  </Button>
                  {canDelete ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      className="text-v2-danger hover:bg-v2-danger/10"
                      onClick={() => void handleDelete(attachment)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      حذف
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          )
          })
        )}
      </div>

      {preview ? <PreviewModal attachment={preview} onClose={() => setPreview(null)} /> : null}
    </div>
  )
}
