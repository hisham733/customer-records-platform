import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import CustomersPage from '../src/pages/CustomersPage'
import { listCustomers } from '../src/lib/customers'

vi.mock('../src/lib/auth', () => ({ useCan: () => () => true }))

vi.mock('../src/lib/customers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/customers')>()
  return { ...actual, listCustomers: vi.fn() }
})

const mockedList = vi.mocked(listCustomers)

const customer = {
  id: 'c1',
  canonical_house_number: '43-6',
  raw_house_number: '43 -- 6',
  house_number_sort_key: 'A000000000043-000006|43-6',
  full_name: 'أحمد علي',
  block: 'البلوك 4',
  notes: null,
  extra_fields: {},
  created_by: null,
  created_at: '',
  updated_at: '2026-11-23T00:00:00Z',
}

beforeEach(() => {
  mockedList.mockReset()
  mockedList.mockResolvedValue({ items: [customer], page: 1, page_size: 50, total: 1, pages: 1 })
})

describe('CustomersPage live search', () => {
  it('sends the typed owner filter without a submit button', async () => {
    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('أحمد علي')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('تصفية بالاسم'), { target: { value: 'احمد' } })

    await waitFor(
      () => expect(mockedList).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'احمد' })),
      { timeout: 2000 },
    )
    expect(screen.queryByRole('button', { name: 'بحث' })).not.toBeInTheDocument()
  })

  it('cancels the previous request through AbortController', async () => {
    const view = render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )
    await waitFor(() => expect(mockedList).toHaveBeenCalled())
    const signal = mockedList.mock.calls[0][0]?.signal
    expect(signal).toBeInstanceOf(AbortSignal)
    view.unmount()
    expect(signal?.aborted).toBe(true)
  })
})
