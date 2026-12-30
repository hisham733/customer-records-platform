import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import NewCustomerPage from '../src/pages/NewCustomerPage'
import { createCustomer } from '../src/lib/customers'

vi.mock('../src/lib/auth', () => ({ useCan: () => () => true }))
vi.mock('../src/components/LocationPickerMap', () => ({
  default: ({ onConfirm }: { onConfirm: (latitude: number, longitude: number) => void }) => (
    <div>
      <p>map-picker</p>
      <button type="button" onClick={() => onConfirm(24.5, 46.5)}>
        confirm-map
      </button>
    </div>
  ),
}))

vi.mock('../src/lib/customers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/customers')>()
  return { ...actual, createCustomer: vi.fn() }
})

const mockedCreate = vi.mocked(createCustomer)

beforeEach(() => {
  mockedCreate.mockReset()
})

describe('NewCustomerPage', () => {
  it('selects coordinates from the map picker', async () => {
    render(
      <MemoryRouter initialEntries={['/customers/new']}>
        <Routes>
          <Route path="/customers/new" element={<NewCustomerPage />} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'اختيار من الخريطة' }))
    expect(await screen.findByText('map-picker')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'confirm-map' }))
    expect(await screen.findByText('24.500000, 46.500000')).toBeInTheDocument()
  })

  it('saves name, block, house number and note then opens the record', async () => {
    mockedCreate.mockResolvedValue({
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
      updated_at: '',
    })

    render(
      <MemoryRouter initialEntries={['/customers/new']}>
        <Routes>
          <Route path="/customers/new" element={<NewCustomerPage />} />
          <Route path="/customers/:id" element={<p>detail-page</p>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('المالك'), { target: { value: 'أحمد علي' } })
    fireEvent.change(screen.getByLabelText('البلوك'), { target: { value: 'البلوك 4' } })
    fireEvent.change(screen.getByLabelText('رقم المنزل'), { target: { value: '43 -- 6' } })
    fireEvent.change(screen.getByLabelText('الهاتف'), { target: { value: '123456789' } })
    fireEvent.change(screen.getByLabelText('الموقع'), { target: { value: 'حي الصفا' } })
    fireEvent.click(screen.getByRole('button', { name: 'حفظ العميل' }))

    await waitFor(() =>
      expect(mockedCreate).toHaveBeenCalledWith({
        raw_house_number: '43 -- 6',
        full_name: 'أحمد علي',
        phone: '123456789',
        location: 'حي الصفا',
        latitude: null,
        longitude: null,
        block: 'البلوك 4',
        notes: null,
      }),
    )
    expect(await screen.findByText('detail-page')).toBeInTheDocument()
  })
})
