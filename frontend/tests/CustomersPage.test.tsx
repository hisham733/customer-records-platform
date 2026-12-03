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

function customer(house: string, name: string, id: string, block?: string) {
  return {
    id,
    canonical_house_number: house,
    raw_house_number: house,
    house_number_sort_key: house,
    full_name: name,
    block: block ?? null,
    notes: null,
    extra_fields: {},
    created_by: null,
    created_at: '',
    updated_at: '2026-11-23T00:00:00Z',
  }
}

beforeEach(() => {
  mockedList.mockReset()
})

describe('CustomersPage', () => {
  it('renders search results and the total count', async () => {
    mockedList.mockResolvedValue({
      items: [customer('41', 'Ali', '1'), customer('41-1', 'Siti', '2')],
      page: 1,
      page_size: 50,
      total: 2,
      pages: 1,
    })

    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Ali')).toBeInTheDocument()
    expect(screen.getByText('Siti')).toBeInTheDocument()
    expect(screen.getByText('2 نتيجة')).toBeInTheDocument()
    expect(screen.getByText('الصفحة 1 من 1')).toBeInTheDocument()
  })

  it('filters by owner as the user types after a short delay', async () => {
    mockedList.mockResolvedValue({
      items: [customer('41', 'أحمد علي', '1', 'البلوك 4')],
      page: 1,
      page_size: 50,
      total: 1,
      pages: 1,
    })

    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('أحمد علي')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('تصفية بالاسم'), { target: { value: 'أحمد' } })

    await waitFor(
      () => expect(mockedList).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'أحمد' })),
      { timeout: 2000 },
    )
    expect(screen.getByText(/البلوك 4/)).toBeInTheDocument()
  })

  it('aborts the in-flight request when the page closes', async () => {
    mockedList.mockResolvedValue({ items: [], page: 1, page_size: 50, total: 0, pages: 0 })
    const view = render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )
    await waitFor(() => expect(mockedList).toHaveBeenCalled())
    const signal = mockedList.mock.calls[0][0]?.signal
    view.unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('shows an empty state when nothing matches', async () => {
    mockedList.mockResolvedValue({
      items: [],
      page: 1,
      page_size: 50,
      total: 0,
      pages: 0,
    })

    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('لا يوجد عملاء مطابقون.')).toBeInTheDocument()
  })
})
