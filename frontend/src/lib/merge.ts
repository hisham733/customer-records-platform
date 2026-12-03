import { apiRequest } from './api'
import type { Attachment } from './attachments'
import type { Customer } from './customers'

export interface CustomerMergeResult {
  target: Customer
  source_house_number: string
  moved_attachments: number
  changed_fields: string[]
  merged_at: string
}

export interface AttachmentMergeResult {
  attachment: Attachment
  pages: number
  source_ids: string[]
}

export async function mergeCustomer(
  targetId: string,
  sourceId: string,
  confirmation: string,
): Promise<CustomerMergeResult> {
  return apiRequest<CustomerMergeResult>(`/api/customers/${targetId}/merge`, {
    method: 'POST',
    body: JSON.stringify({ source_id: sourceId, confirmation }),
  })
}

export async function mergeAttachments(
  customerId: string,
  attachmentIds: string[],
  label: string,
): Promise<AttachmentMergeResult> {
  return apiRequest<AttachmentMergeResult>(`/api/customers/${customerId}/attachments/merge`, {
    method: 'POST',
    body: JSON.stringify({ attachment_ids: attachmentIds, label }),
  })
}
