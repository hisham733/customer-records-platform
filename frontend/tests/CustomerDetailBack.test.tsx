import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import CustomerDetailPage from '../src/pages/CustomerDetailPage'
import { getCustomer, listOwnerHistory } from '../src/lib/customers'

vi.mock('../src/lib/auth', () => ({ useCan: () => () => false }))
vi.mock('../src/components/AttachmentList', () => ({ default: () => null }))
vi.mock('../src/lib/customers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/customers')>()
  return { ...actual, getCustomer: vi.fn(), listOwnerHistory: vi.fn() }
})

const mockedGet = vi.mocked(getCustomer)
const mockedOwnerHistory = vi.mocked(listOwnerHistory)

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location-search">{location.search}</output>
}

describe('CustomerDetailPage back link', () => {
  it('returns to the filtered list from router state', async () => {
    mockedGet.mockResolvedValue({
      id: 'customer-1',
      canonical_house_number: '41-2',
      raw_house_number: '41-2',
      house_number_sort_key: '41-2',
      full_name: 'أحمد علي',
      block: '4',
      phone: null,
      location: null,
      latitude: null,
      longitude: null,
      notes: null,
      extra_fields: {},
      created_by: null,
      created_at: '2026-11-23T00:00:00Z',
      updated_at: '2026-11-23T00:00:00Z',
    })
    mockedOwnerHistory.mockResolvedValue({
      items: [],
      page: 1,
      page_size: 5,
      total: 0,
      pages: 0,
    })

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: '/customers/customer-1',
            state: { from: '/customers?name=Ali&page=2&size=100' },
          },
        ]}
      >
        <LocationProbe />
        <Routes>
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
          <Route path="/customers" element={<div>قائمة العملاء</div>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByText('العودة إلى العملاء'))

    await waitFor(() => {
      const params = new URLSearchParams(screen.getByTestId('location-search').textContent ?? '')
      expect(params.get('name')).toBe('Ali')
      expect(params.get('page')).toBe('2')
      expect(params.get('size')).toBe('100')
    })
  })
})
