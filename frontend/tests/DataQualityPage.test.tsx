import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import DataQualityPage from '../src/pages/DataQualityPage'
import {
  getDataQualitySummary,
  getDuplicateGroups,
  getInvalidHouses,
  getMissingBlock,
} from '../src/lib/dataQuality'

vi.mock('../src/lib/features', () => ({ CUSTOMER_MERGING_ENABLED: true }))

vi.mock('../src/lib/dataQuality', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/dataQuality')>()
  return {
    ...actual,
    getDataQualitySummary: vi.fn(),
    getDuplicateGroups: vi.fn(),
    getMissingBlock: vi.fn(),
    getInvalidHouses: vi.fn(),
  }
})

const mockedSummary = vi.mocked(getDataQualitySummary)
const mockedGroups = vi.mocked(getDuplicateGroups)
const mockedMissing = vi.mocked(getMissingBlock)
const mockedInvalid = vi.mocked(getInvalidHouses)

const member = (id: string, house: string) => ({
  id,
  canonical_house_number: house,
  raw_house_number: house,
  full_name: 'أحمد علي',
  block: '4',
  attachment_count: 2,
  updated_at: '2026-11-26T10:00:00Z',
})

beforeEach(() => {
  mockedSummary.mockReset()
  mockedGroups.mockReset()
  mockedMissing.mockReset()
  mockedInvalid.mockReset()
  mockedSummary.mockResolvedValue({
    total_customers: 10,
    duplicate_groups: 1,
    duplicate_customers: 2,
    missing_block_customers: 3,
    invalid_house_customers: 0,
    unknown_name_customers: 4,
  })
  mockedGroups.mockResolvedValue({
    items: [
      {
        group_key: 'g1',
        name: 'أحمد علي',
        block: '4',
        member_count: 2,
        members: [member('c1', '41'), member('c2', '41-1')],
      },
    ],
    page: 1,
    page_size: 25,
    total: 1,
    pages: 1,
  })
  mockedMissing.mockResolvedValue({
    items: [
      {
        id: 'c3',
        canonical_house_number: '42',
        raw_house_number: '42',
        full_name: 'بلا بلوك',
        block: null,
        attachment_count: 0,
        updated_at: '2026-11-26T10:00:00Z',
      },
    ],
    page: 1,
    page_size: 50,
    total: 1,
    pages: 1,
  })
  mockedInvalid.mockResolvedValue({ items: [], page: 1, page_size: 50, total: 0, pages: 0 })
})

describe('DataQualityPage', () => {
  it('shows summary, duplicate groups and missing-block rows', async () => {
    render(
      <MemoryRouter>
        <DataQualityPage />
      </MemoryRouter>,
    )
    expect((await screen.findAllByText(/أحمد علي/)).length).toBeGreaterThan(0)
    expect(screen.getByText('10')).toBeInTheDocument()
    expect(screen.getByText('عملاء باسم «غير معروف»')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /بلا بلوك/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /اجعله الهدف/ })[0]).toHaveAttribute(
      'href',
      '/customers/c1?mergeSource=c2',
    )
  })

  it('shows Arabic empty states', async () => {
    mockedSummary.mockResolvedValue({
      total_customers: 0,
      duplicate_groups: 0,
      duplicate_customers: 0,
      missing_block_customers: 0,
      invalid_house_customers: 0,
      unknown_name_customers: 0,
    })
    mockedGroups.mockResolvedValue({ items: [], page: 1, page_size: 25, total: 0, pages: 0 })
    mockedMissing.mockResolvedValue({ items: [], page: 1, page_size: 50, total: 0, pages: 0 })
    mockedInvalid.mockResolvedValue({ items: [], page: 1, page_size: 50, total: 0, pages: 0 })
    render(
      <MemoryRouter>
        <DataQualityPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('لا توجد مجموعات تكرار محتملة.')).toBeInTheDocument()
    expect(screen.getByText('لا يوجد عملاء بلا بلوك.')).toBeInTheDocument()
    expect(screen.getByText('لا توجد أرقام منزل غير صحيحة.')).toBeInTheDocument()
  })

  it('requests the next pages', async () => {
    mockedGroups.mockResolvedValue({
      items: [
        {
          group_key: 'g1',
          name: 'أحمد علي',
          block: '4',
          member_count: 2,
          members: [member('c1', '41'), member('c2', '41-1')],
        },
      ],
      page: 1,
      page_size: 25,
      total: 2,
      pages: 2,
    })
    mockedMissing.mockResolvedValue({
      items: [],
      page: 1,
      page_size: 50,
      total: 0,
      pages: 0,
    })
    render(
      <MemoryRouter>
        <DataQualityPage />
      </MemoryRouter>,
    )
    await screen.findAllByText(/أحمد علي/)
    const nextButtons = screen.getAllByRole('button', { name: 'التالي' })
    fireEvent.click(nextButtons[0])
    await waitFor(() =>
      expect(mockedGroups).toHaveBeenLastCalledWith(2),
    )
  })
})
