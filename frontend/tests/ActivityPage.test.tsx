import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ActivityPage from '../src/pages/ActivityPage'
import { listAuditEvents } from '../src/lib/audit'

vi.mock('../src/lib/audit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/audit')>()
  return { ...actual, listAuditEvents: vi.fn() }
})

const mockedList = vi.mocked(listAuditEvents)

const event = {
  id: 'e1',
  occurred_at: '2026-11-26T10:00:00Z',
  actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
  action: 'settings.updated',
  entity: { type: 'settings', id: '1' },
  metadata: { changed_fields: ['max_file_size_mb'], max_file_size_mb: 5 },
  source: { ip: '192.168.1.2', user_agent: 'test' },
}

beforeEach(() => {
  mockedList.mockReset()
  mockedList.mockResolvedValue({ items: [event], page: 1, page_size: 50, total: 1, pages: 1 })
})

describe('ActivityPage', () => {
  it('renders Arabic actions and sends the filters', async () => {
    render(<ActivityPage />)
    expect(await screen.findByText('تعديل الإعدادات')).toBeInTheDocument()
    expect(screen.getByText('مدير المكتب')).toBeInTheDocument()
    expect(screen.getByText('الحد الأقصى للحجم')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('الإجراء'), {
      target: { value: 'settings.updated' },
    })
    fireEvent.change(screen.getByLabelText('المستخدم'), { target: { value: 'admin' } })
    fireEvent.click(screen.getByRole('button', { name: 'تصفية' }))
    await waitFor(() =>
      expect(mockedList).toHaveBeenLastCalledWith(
        expect.objectContaining({ action: 'settings.updated', actor: 'admin', page: 1 }),
      ),
    )
  })

  it('shows the Arabic empty state', async () => {
    mockedList.mockResolvedValue({ items: [], page: 1, page_size: 50, total: 0, pages: 0 })
    render(<ActivityPage />)
    expect(await screen.findByText('لا توجد أحداث مطابقة.')).toBeInTheDocument()
  })
})
