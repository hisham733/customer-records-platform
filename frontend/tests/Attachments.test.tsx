import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AttachmentList from '../src/components/AttachmentList'
import CustomerDetailPage from '../src/pages/CustomerDetailPage'
import {
  fetchAttachmentFile,
  listAttachments,
  recordAttachmentShare,
} from '../src/lib/attachments'
import { getCustomer } from '../src/lib/customers'

const permissions = new Set<string>()

vi.mock('../src/lib/auth', () => ({
  useCan: () => (permission: string) => permissions.has(permission),
}))

vi.mock('../src/lib/customers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/customers')>()
  return { ...actual, getCustomer: vi.fn(), updateCustomer: vi.fn(), deleteCustomer: vi.fn() }
})

vi.mock('../src/lib/attachments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/attachments')>()
  return {
    ...actual,
    listAttachments: vi.fn(),
    deleteAttachment: vi.fn(),
    fetchAttachmentFile: vi.fn(),
    recordAttachmentShare: vi.fn(),
  }
})

const mockedList = vi.mocked(listAttachments)
const mockedCustomer = vi.mocked(getCustomer)
const mockedFetchFile = vi.mocked(fetchAttachmentFile)
const mockedRecordShare = vi.mocked(recordAttachmentShare)

const attachment = {
  id: 'a1',
  customer_id: 'c1',
  label: 'Rent receipt',
  original_filename: 'receipt.pdf',
  mime_type: 'application/pdf',
  file_size_bytes: 1536,
  source_type: 'upload' as const,
  public_token: 't'.repeat(43),
  public_url: `/f/${'t'.repeat(43)}`,
  uploaded_by: 'u1',
  uploaded_by_name: 'Office Admin',
  created_at: '2026-11-23T10:00:00Z',
}

beforeEach(() => {
  permissions.clear()
  mockedList.mockReset()
  mockedCustomer.mockReset()
  mockedFetchFile.mockReset()
  mockedRecordShare.mockReset()
  mockedRecordShare.mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined })
})

describe('attachment metadata', () => {
  it('renders label, size, source, uploader, and link', async () => {
    mockedList.mockResolvedValue([attachment])
    render(<AttachmentList customerId="c1" canDelete={false} />)
    expect(await screen.findByText('Rent receipt')).toBeInTheDocument()
    expect(screen.getByText(/1\.5 ك\.ب/)).toBeInTheDocument()
    expect(screen.getByText(/Office Admin/)).toBeInTheDocument()
    expect(screen.getByText('نسخ الرابط')).toBeInTheDocument()
    expect(screen.queryByText('حذف')).not.toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    mockedList.mockResolvedValue([])
    render(<AttachmentList customerId="c1" canDelete />)
    expect(await screen.findByText('لا توجد مستندات مرفقة بعد.')).toBeInTheDocument()
  })
})

describe('customer detail attachment gating', () => {
  it('hides metadata without attachments.view', async () => {
    permissions.add('customers.view')
    mockedCustomer.mockResolvedValue({
      id: 'c1',
      canonical_house_number: '41',
      raw_house_number: '41',
      house_number_sort_key: 'A000000000041-000000|41',
      full_name: 'Ali',
      notes: null,
      extra_fields: {},
      created_by: null,
      created_at: '',
      updated_at: '',
    })
    mockedList.mockResolvedValue([attachment])

    render(
      <MemoryRouter initialEntries={['/customers/c1']}>
        <Routes>
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'المستندات' }))
    expect(
      await screen.findByText('لا تملك صلاحية عرض مستندات هذا العميل.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Rent receipt')).not.toBeInTheDocument()
    expect(mockedList).not.toHaveBeenCalled()
  })

  it('hides change owner while the imported name is غير معروف', async () => {
    permissions.add('customers.view')
    permissions.add('customers.edit')
    mockedCustomer.mockResolvedValue({
      id: 'c1',
      canonical_house_number: '41',
      raw_house_number: '41',
      house_number_sort_key: 'A000000000041-000000|41',
      full_name: 'غير معروف',
      notes: null,
      extra_fields: {},
      created_by: null,
      created_at: '',
      updated_at: '',
    })
    mockedList.mockResolvedValue([])

    render(
      <MemoryRouter initialEntries={['/customers/c1']}>
        <Routes>
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'غير معروف' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'تعديل' })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'تغيير المالك' }),
    ).not.toBeInTheDocument()
  })

  it('shows change owner for a real customer name', async () => {
    permissions.add('customers.view')
    permissions.add('customers.edit')
    mockedCustomer.mockResolvedValue({
      id: 'c1',
      canonical_house_number: '41',
      raw_house_number: '41',
      house_number_sort_key: 'A000000000041-000000|41',
      full_name: 'Ali',
      notes: null,
      extra_fields: {},
      created_by: null,
      created_at: '',
      updated_at: '',
    })
    mockedList.mockResolvedValue([])

    render(
      <MemoryRouter initialEntries={['/customers/c1']}>
        <Routes>
          <Route path="/customers/:id" element={<CustomerDetailPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Ali' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'تغيير المالك' })).toBeInTheDocument()
  })
})

describe('sharing through the system sheet', () => {
  it('shares the downloaded file and records the audit event', async () => {
    mockedList.mockResolvedValue([attachment])
    const file = new File(['pdf'], 'receipt.pdf', { type: 'application/pdf' })
    mockedFetchFile.mockResolvedValue(file)
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    })

    render(<AttachmentList customerId="c1" canDelete={false} />)
    fireEvent.click(await screen.findByRole('button', { name: 'مشاركة' }))

    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({ files: [file], title: 'Rent receipt' }),
    )
    await waitFor(() =>
      expect(mockedRecordShare).toHaveBeenCalledWith('a1', 'shared'),
    )
  })

  it('records a cancelled share and shows no error', async () => {
    mockedList.mockResolvedValue([attachment])
    const file = new File(['pdf'], 'receipt.pdf', { type: 'application/pdf' })
    mockedFetchFile.mockResolvedValue(file)
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new DOMException('cancelled', 'AbortError')),
    })
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    })

    render(<AttachmentList customerId="c1" canDelete={false} />)
    fireEvent.click(await screen.findByRole('button', { name: 'مشاركة' }))

    await waitFor(() =>
      expect(mockedRecordShare).toHaveBeenCalledWith('a1', 'cancelled'),
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('falls back to saving the file when file sharing is unavailable', async () => {
    mockedList.mockResolvedValue([attachment])
    const file = new File(['pdf'], 'receipt.pdf', { type: 'application/pdf' })
    mockedFetchFile.mockResolvedValue(file)
    const createObjectURL = vi.fn(() => 'blob:test')
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    })
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined)

    render(<AttachmentList customerId="c1" canDelete={false} />)
    fireEvent.click(await screen.findByRole('button', { name: 'مشاركة' }))

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledWith(file))
    expect(click).toHaveBeenCalled()
    expect(await screen.findByText(/تم حفظ الملف/)).toBeInTheDocument()
    expect(mockedRecordShare).not.toHaveBeenCalled()
    click.mockRestore()
  })
})
