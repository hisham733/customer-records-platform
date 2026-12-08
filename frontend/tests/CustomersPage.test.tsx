import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import CustomersPage from '../src/pages/CustomersPage'
import { listCustomers } from '../src/lib/customers'

vi.mock('../src/lib/auth', () => ({ useCan: () => () => true }))

vi.mock('../src/lib/customers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/customers')>()
  return { ...actual, listCustomers: vi.fn() }
})

const mockedList = vi.mocked(listCustomers)

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location-search">{location.search}</output>
}

function HistoryButtons() {
  const navigate = useNavigate()
  return (
    <>
      <button type="button" onClick={() => navigate(-1)}>
        back
      </button>
      <button type="button" onClick={() => navigate(1)}>
        forward
      </button>
    </>
  )
}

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

  it('requests 20 customers per page and offers 20/100/500', async () => {
    mockedList.mockResolvedValue({
      items: [customer('41', 'Ali', '1')],
      page: 1,
      page_size: 20,
      total: 1,
      pages: 1,
    })

    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )

    await waitFor(() =>
      expect(mockedList).toHaveBeenLastCalledWith(expect.objectContaining({ pageSize: 20 })),
    )
    const selector = screen.getByLabelText('لكل صفحة') as HTMLSelectElement
    expect(Array.from(selector.options).map((option) => option.value)).toEqual(['20', '100', '500'])

    fireEvent.change(selector, { target: { value: '100' } })
    await waitFor(() =>
      expect(mockedList).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, pageSize: 100 }),
      ),
    )
  })

  it('restores filters, page, and size from the URL', async () => {
    mockedList.mockImplementation(async (params) => ({
      items: [customer(`41-${params.page}`, `صفحة ${params.page}`, `id-${params.page}`)],
      page: params.page ?? 1,
      page_size: params.pageSize ?? 20,
      total: 2,
      pages: 2,
    }))

    render(
      <MemoryRouter
        initialEntries={[
          '/customers?name=علي&block=21&house=41&phone=0123&page=2&size=100',
        ]}
      >
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('صفحة 2')).toBeInTheDocument()
    expect(mockedList).toHaveBeenCalledTimes(1)
    expect(mockedList).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'علي',
        block: '21',
        house: '41',
        phone: '0123',
        page: 2,
        pageSize: 100,
      }),
    )
  })

  it('restores page 434 with one direct request', async () => {
    mockedList.mockImplementation(async (params) => ({
      items: [customer('434-1', 'page 434', 'id-434')],
      page: params.page ?? 1,
      page_size: params.pageSize ?? 20,
      total: 8672,
      pages: 434,
    }))

    render(
      <MemoryRouter initialEntries={['/customers?page=434&size=20']}>
        <LocationProbe />
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('page 434')).toBeInTheDocument()
    expect(mockedList).toHaveBeenCalledTimes(1)
    expect(mockedList).toHaveBeenCalledWith(
      expect.objectContaining({ page: 434, pageSize: 20 }),
    )
    expect(screen.queryByText('page 1')).toBeNull()
  })

  it('appends only the next page when clicking next', async () => {
    mockedList.mockImplementation(async (params) => ({
      items: [customer(`h-${params.page}`, `page-${params.page}`, `id-${params.page}`)],
      page: params.page ?? 1,
      page_size: params.pageSize ?? 20,
      total: 40,
      pages: 2,
    }))

    render(
      <MemoryRouter>
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('page-1')).toBeInTheDocument()
    fireEvent.click(screen.getByText('التالي'))

    expect(await screen.findByText('page-2')).toBeInTheDocument()
    expect(screen.getByText('page-1')).toBeInTheDocument()
    expect(mockedList.mock.calls.map(([params]) => params.page)).toEqual([1, 2])
  })

  it('corrects an out-of-range page with at most one extra request', async () => {
    mockedList.mockImplementation(async (params) => {
      if (params.page === 999) {
        return {
          items: [],
          page: 999,
          page_size: params.pageSize ?? 20,
          total: 8672,
          pages: 434,
        }
      }
      return {
        items: [customer('434-1', 'page 434', 'id-434')],
        page: params.page ?? 1,
        page_size: params.pageSize ?? 20,
        total: 8672,
        pages: 434,
      }
    })

    render(
      <MemoryRouter initialEntries={['/customers?page=999&size=20']}>
        <LocationProbe />
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('page 434')).toBeInTheDocument()
    expect(mockedList).toHaveBeenCalledTimes(2)
    expect(mockedList.mock.calls.map(([params]) => params.page)).toEqual([999, 434])
    const params = new URLSearchParams(screen.getByTestId('location-search').textContent ?? '')
    expect(params.get('page')).toBe('434')
  })

  it('restores pages on browser back and forward without fan-out', async () => {
    mockedList.mockImplementation(async (params) => ({
      items: [customer(`h-${params.page}`, `page-${params.page}`, `id-${params.page}`)],
      page: params.page ?? 1,
      page_size: params.pageSize ?? 20,
      total: 60,
      pages: 3,
    }))

    render(
      <MemoryRouter
        initialEntries={['/customers?page=1&size=20', '/customers?page=3&size=20']}
        initialIndex={1}
      >
        <HistoryButtons />
        <CustomersPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('page-3')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'back' }))
    expect(await screen.findByText('page-1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'forward' }))
    expect(await screen.findByText('page-3')).toBeInTheDocument()
    expect(mockedList.mock.calls.map(([params]) => params.page)).toEqual([3, 1, 3])
  })

  it('writes the live search to the URL', async () => {
    mockedList.mockResolvedValue({ items: [], page: 1, page_size: 20, total: 0, pages: 0 })

    render(
      <MemoryRouter>
        <LocationProbe />
        <CustomersPage />
      </MemoryRouter>,
    )

    fireEvent.change(await screen.findByLabelText('تصفية بالاسم'), {
      target: { value: 'أحمد' },
    })

    await waitFor(() => {
      const params = new URLSearchParams(screen.getByTestId('location-search').textContent ?? '')
      expect(params.get('name')).toBe('أحمد')
      expect(params.get('page')).toBeNull()
    })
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
