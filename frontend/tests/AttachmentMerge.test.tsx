import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AttachmentList from '../src/components/AttachmentList'
import { listAttachments } from '../src/lib/attachments'
import { mergeAttachments } from '../src/lib/merge'

vi.mock('../src/lib/auth', () => ({
  useCan: () => (permission: string) =>
    ['attachments.merge', 'attachments.view', 'attachments.upload'].includes(permission),
}))
vi.mock('../src/lib/dialog', () => ({
  useDialog: () => ({ confirm: vi.fn(async () => true) }),
}))
vi.mock('../src/lib/features', () => ({ MERGING_ENABLED: true }))
vi.mock('../src/lib/attachments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/attachments')>()
  return { ...actual, listAttachments: vi.fn() }
})
vi.mock('../src/lib/merge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/merge')>()
  return { ...actual, mergeAttachments: vi.fn() }
})

const mockedList = vi.mocked(listAttachments)
const mockedMerge = vi.mocked(mergeAttachments)

const first = {
  id: 'a1',
  customer_id: 'c1',
  label: 'الأول',
  original_filename: 'first.pdf',
  mime_type: 'application/pdf',
  file_size_bytes: 100,
  source_type: 'upload' as const,
  public_token: 't1',
  public_url: '/f/t1',
  uploaded_by: null,
  uploaded_by_name: null,
  created_at: '2026-11-26T10:00:00Z',
}
const second = { ...first, id: 'a2', label: 'الثاني', original_filename: 'second.pdf', public_token: 't2', public_url: '/f/t2' }

beforeEach(() => {
  mockedList.mockReset()
  mockedMerge.mockReset()
  mockedList.mockResolvedValue([first, second])
  mockedMerge.mockResolvedValue({
    attachment: { ...first, id: 'a3', label: 'مستند مدمج', source_type: 'merge', public_token: 't3', public_url: '/f/t3' },
    pages: 2,
    source_ids: ['a1', 'a2'],
  })
})

describe('AttachmentList merge', () => {
  it('selects, merges and keeps originals visible', async () => {
    render(<AttachmentList customerId="c1" canDelete={false} />)
    expect(await screen.findByText('الأول')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'دمج مستندات' }))
    fireEvent.click(screen.getByLabelText('اختيار first.pdf'))
    fireEvent.click(screen.getByLabelText('اختيار second.pdf'))
    fireEvent.click(screen.getByRole('button', { name: /دمج 2 مستندات في PDF/ }))

    await waitFor(() =>
      expect(mockedMerge).toHaveBeenCalledWith('c1', ['a1', 'a2'], 'مستند مدمج'),
    )
    expect(await screen.findByText(/دون حذف الأصل/)).toBeInTheDocument()
    expect(screen.getByText('الأول')).toBeInTheDocument()
    expect(screen.getByText('الثاني')).toBeInTheDocument()
  })
})
