import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import CustomerMergeDialog from '../src/components/CustomerMergeDialog'
import { listAttachments } from '../src/lib/attachments'
import { listCustomers } from '../src/lib/customers'
import { mergeCustomer } from '../src/lib/merge'

const toast = vi.fn()
vi.mock('../src/lib/dialog', () => ({ useDialog: () => ({ toast }) }))
vi.mock('../src/lib/attachments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/attachments')>()
  return { ...actual, listAttachments: vi.fn() }
})
vi.mock('../src/lib/customers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/customers')>()
  return { ...actual, listCustomers: vi.fn() }
})
vi.mock('../src/lib/merge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/merge')>()
  return { ...actual, mergeCustomer: vi.fn() }
})

const mockedList = vi.mocked(listCustomers)
const mockedAttachments = vi.mocked(listAttachments)
const mockedMerge = vi.mocked(mergeCustomer)

const target = {
  id: 't1',
  canonical_house_number: '41',
  raw_house_number: '41',
  house_number_sort_key: '41',
  full_name: 'الهدف',
  block: 'A',
  notes: 'هدف',
  extra_fields: {},
  created_by: null,
  created_at: '',
  updated_at: '',
}
const source = { ...target, id: 's1', canonical_house_number: '41-1', raw_house_number: '41-1', full_name: 'المصدر', notes: 'مصدر' }

beforeEach(() => {
  mockedList.mockReset()
  mockedAttachments.mockReset()
  mockedMerge.mockReset()
  toast.mockReset()
  mockedList.mockResolvedValue({ items: [source], page: 1, page_size: 10, total: 1, pages: 1 })
  mockedAttachments.mockResolvedValue([])
  mockedMerge.mockResolvedValue({
    target: { ...target, notes: 'هدف\n\n— من السجل 41-1 (دمج 2026-11-26):\nمصدر' },
    source_house_number: '41-1',
    moved_attachments: 0,
    changed_fields: ['notes'],
    merged_at: '2026-11-26T10:00:00Z',
  })
})

describe('CustomerMergeDialog', () => {
  it('searches, previews, confirms and merges', async () => {
    const onMerged = vi.fn()
    render(<CustomerMergeDialog target={target} open onClose={vi.fn()} onMerged={onMerged} />)

    fireEvent.click(screen.getByRole('button', { name: 'بحث' }))
    expect(await screen.findByText(/41-1/)).toBeInTheDocument()
    fireEvent.click(screen.getByText(/41-1/))
    expect(screen.getByText(/ستُضاف ملاحظات المصدر/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('اكتب البلوك/رقم المنزل للمصدر للتأكيد'), {
      target: { value: 'A/41-1' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'دمج العميل' }))

    await waitFor(() =>
      expect(mockedMerge).toHaveBeenCalledWith('t1', 's1', 'A/41-1'),
    )
    expect(onMerged).toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith('تم دمج العميل.')
  })
})
