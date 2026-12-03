import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import CustomerTable from '../src/components/CustomerTable'
import type { Customer } from '../src/lib/customers'

const customer: Customer = {
  id: 'abc-123',
  canonical_house_number: '41-2',
  raw_house_number: '41 -- 2',
  house_number_sort_key: '41-2',
  full_name: 'Ali Hassan',
  block: 'البلوك 4',
  notes: null,
  extra_fields: {},
  created_by: null,
  created_at: '2026-11-27T00:00:00Z',
  updated_at: '2026-11-27T00:00:00Z',
}

function renderTable(scan = false) {
  return render(
    <MemoryRouter initialEntries={['/customers']}>
      <Routes>
        <Route
          path="/customers"
          element={<CustomerTable customers={[customer]} scan={scan} />}
        />
        <Route path="/customers/:id" element={<div>detail page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CustomerTable', () => {
  it('links the house number and name to the customer detail', () => {
    renderTable()

    expect(screen.getByRole('link', { name: '41-2' })).toHaveAttribute(
      'href',
      '/customers/abc-123',
    )
    expect(screen.getByRole('link', { name: 'Ali Hassan' })).toHaveAttribute(
      'href',
      '/customers/abc-123',
    )
  })

  it('opens the customer when another cell of the row is clicked', async () => {
    renderTable()

    fireEvent.click(screen.getByText('البلوك 4'))

    expect(await screen.findByText('detail page')).toBeInTheDocument()
  })

  it('keeps the scan flag in the links', () => {
    renderTable(true)

    expect(screen.getByRole('link', { name: '41-2' })).toHaveAttribute(
      'href',
      '/customers/abc-123?scan=1',
    )
    expect(screen.getByRole('link', { name: 'Ali Hassan' })).toHaveAttribute(
      'href',
      '/customers/abc-123?scan=1',
    )
  })
})
