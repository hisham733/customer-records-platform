import { ApiError, apiRequest } from './api'

export interface Attachment {
  id: string
  customer_id: string
  label: string | null
  original_filename: string
  mime_type: string
  file_size_bytes: number
  source_type: 'upload' | 'camera_scan' | 'excel_import' | 'merge'
  public_token: string
  public_url: string
  uploaded_by: string | null
  uploaded_by_name: string | null
  created_at: string
}

export interface UploadResult {
  filename: string
  status: 'stored' | 'rejected'
  attachment?: Attachment
  code?: string
  detail?: string
}

export interface UploadBatch {
  stored_count: number
  rejected_count: number
  results: UploadResult[]
}

export async function listAttachments(customerId: string): Promise<Attachment[]> {
  const body = await apiRequest<{ items: Attachment[] }>(
    `/api/customers/${customerId}/attachments`,
  )
  return body.items
}

export async function uploadAttachments(
  customerId: string,
  files: File[],
  label: string,
  sourceType: 'upload' | 'camera_scan' = 'upload',
): Promise<UploadBatch> {
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  if (label.trim()) form.append('label', label.trim())
  form.append('source_type', sourceType)

  const response = await fetch(`/api/customers/${customerId}/attachments`, {
    method: 'POST',
    credentials: 'same-origin',
    body: form,
    headers: { Accept: 'application/json' },
  })

  const text = await response.text()
  const body = text ? JSON.parse(text) : null
  if (!response.ok) {
    const code = typeof body?.code === 'string' ? body.code : `http_${response.status}`
    const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${response.status}`
    throw new ApiError(response.status, code, detail, body?.context ?? {})
  }
  return body as UploadBatch
}

export async function deleteAttachment(id: string): Promise<void> {
  await apiRequest<null>(`/api/attachments/${id}`, { method: 'DELETE' })
}

export function downloadUrl(id: string): string {
  return `/api/attachments/${id}/download`
}

export function absolutePublicUrl(publicUrl: string): string {
  return new URL(publicUrl, window.location.origin).toString()
}

export function uploadFileWithProgress(
  customerId: string,
  file: File,
  label: string,
  sourceType: 'upload' | 'camera_scan' = 'upload',
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('files', file)
    if (label.trim()) form.append('label', label.trim())
    form.append('source_type', sourceType)

    const request = new XMLHttpRequest()
    request.open('POST', `/api/customers/${customerId}/attachments`)
    request.withCredentials = true
    request.responseType = 'text'

    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
    }

    request.onload = () => {
      let body: {
        results?: UploadResult[]
        code?: string
        detail?: string
        context?: Record<string, unknown>
      } | null = null
      try {
        body = request.responseText ? JSON.parse(request.responseText) : null
      } catch {
        body = null
      }
      if (request.status >= 200 && request.status < 300 && body?.results?.[0]) {
        onProgress?.(100)
        resolve(body.results[0])
        return
      }
      const code = typeof body?.code === 'string' ? body.code : `http_${request.status}`
      const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${request.status}`
      reject(new ApiError(request.status, code, detail, body?.context ?? {}))
    }

    request.onerror = () => reject(new ApiError(0, 'network_error', 'تعذر الاتصال بالخادم.'))
    request.onabort = () => reject(new DOMException('Aborted', 'AbortError'))

    signal?.addEventListener('abort', () => request.abort(), { once: true })
    request.send(form)
  })
}

export async function fetchAttachmentFile(attachment: Attachment): Promise<File> {
  const response = await fetch(downloadUrl(attachment.id), { credentials: 'same-origin' })
  if (!response.ok) {
    throw new ApiError(response.status, `http_${response.status}`, `HTTP ${response.status}`)
  }
  const blob = await response.blob()
  return new File([blob], attachment.original_filename, { type: attachment.mime_type })
}

export function canShareFile(file: File): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false
  }
  if (typeof navigator.canShare !== 'function') {
    return false
  }
  try {
    return navigator.canShare({ files: [file] })
  } catch {
    return false
  }
}

export async function recordAttachmentShare(
  attachmentId: string,
  outcome: 'shared' | 'cancelled',
): Promise<void> {
  await apiRequest(`/api/attachments/${attachmentId}/shared`, {
    method: 'POST',
    body: JSON.stringify({ channel: 'whatsapp', outcome }),
  })
}
