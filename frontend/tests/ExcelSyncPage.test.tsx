import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ExcelSyncPage from '../src/pages/ExcelSyncPage'
import {
  downloadRegisterExport,
  downloadReport,
  listIssueGroups,
  listIssues,
  listJobs,
} from '../src/lib/excel'

const permissions = new Set<string>()

vi.mock('../src/lib/auth', () => ({
  useCan: () => (permission: string) => permissions.has(permission),
}))

vi.mock('../src/lib/excel', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/excel')>()
  return {
    ...actual,
    listJobs: vi.fn(),
    getJob: vi.fn(),
    listIssues: vi.fn(),
    listIssueGroups: vi.fn(),
    uploadImport: vi.fn(),
    downloadExport: vi.fn(),
    downloadRegisterExport: vi.fn(),
    downloadReport: vi.fn(),
  }
})

const mockedJobs = vi.mocked(listJobs)
const mockedIssues = vi.mocked(listIssues)
const mockedGroups = vi.mocked(listIssueGroups)
const mockedReport = vi.mocked(downloadReport)
const mockedRegisterExport = vi.mocked(downloadRegisterExport)

const job = {
  id: 'job-1',
  filename: 'customers.xlsx',
  status: 'completed' as const,
  total_rows: 2,
  processed_rows: 2,
  created_count: 1,
  updated_count: 1,
  files_ingested_count: 1,
  issues_count: 1,
  created_by: null,
  error_message: null,
  created_at: '2026-11-23T10:00:00Z',
  started_at: null,
  finished_at: null,
}

beforeEach(() => {
  permissions.clear()
  mockedJobs.mockReset()
  mockedIssues.mockReset()
  mockedGroups.mockReset()
  mockedReport.mockReset()
  mockedRegisterExport.mockReset()
  mockedRegisterExport.mockResolvedValue(undefined)
  mockedGroups.mockResolvedValue([])
})

describe('ExcelSyncPage', () => {
  it('shows export, jobs, and issues to permitted users', async () => {
    permissions.add('excel.export')
    permissions.add('excel.import')
    mockedJobs.mockResolvedValue({
      items: [job],
      page: 1,
      page_size: 20,
      total: 1,
      pages: 1,
    })
    mockedGroups.mockResolvedValue([
      { code: 'missing_file', issue_type: 'missing_file', label: 'ملف مفقود', count: 1, rows: [3] },
    ])
    mockedIssues.mockResolvedValue({
      items: [
        {
          id: 'issue-1',
          row_number: 3,
          house_number: '41',
          block: '1',
          issue_type: 'missing_file',
          issue_code: 'missing_file',
          value: 'C:\\LegacyDocs\\missing.pdf',
          message: 'The referenced file does not exist.',
        },
      ],
      page: 1,
      page_size: 200,
      total: 1,
      pages: 1,
    })

    render(<ExcelSyncPage />)

    expect(await screen.findByText('customers.xlsx')).toBeInTheDocument()
    expect(screen.getByText('تصدير إلى إكسل')).toBeInTheDocument()
    const row = screen.getByText('customers.xlsx').closest('tr')
    expect(row?.textContent).toContain('2/2')

    fireEvent.click(screen.getByText('customers.xlsx'))
    await waitFor(() =>
      expect(screen.getByText('الملف المرجعي غير موجود.')).toBeInTheDocument(),
    )
    expect(await screen.findByText('ملخص المشكلات حسب النوع')).toBeInTheDocument()
    expect(screen.getAllByText('ملف مفقود').length).toBeGreaterThan(0)
    expect(screen.getByRole('columnheader', { name: 'البلوك' })).toHaveClass('text-center')
    expect(screen.getByText('41').closest('td')).toHaveClass('text-center')
    fireEvent.click(screen.getByText('تنزيل التقرير'))
    expect(mockedReport).toHaveBeenCalledWith('job-1')
  })

  it('exports the general register with the selected columns', async () => {
    permissions.add('excel.export')
    mockedJobs.mockResolvedValue({ items: [], page: 1, page_size: 20, total: 0, pages: 0 })
    render(<ExcelSyncPage />)

    expect(await screen.findByText('السجل العام')).toBeInTheDocument()
    for (const label of ['الرقم', 'الاسم', 'بلوك', 'رقم المنزل', 'الهاتف', 'الموقع', 'الملاحظات']) {
      expect(screen.getByRole('checkbox', { name: label })).toBeChecked()
    }

    fireEvent.click(screen.getByRole('checkbox', { name: 'الهاتف' }))
    fireEvent.click(screen.getByRole('button', { name: 'السجل العام' }))
    await waitFor(() =>
      expect(mockedRegisterExport).toHaveBeenCalledWith([
        'seq',
        'name',
        'block',
        'house',
        'location',
        'notes',
      ]),
    )

    fireEvent.click(screen.getByText('إلغاء الكل'))
    expect(screen.getByRole('button', { name: 'السجل العام' })).toBeDisabled()
    expect(screen.getByText('اختر عموداً واحداً على الأقل.')).toBeInTheDocument()
  })

  it('hides actions and jobs without permissions', async () => {
    mockedJobs.mockResolvedValue({ items: [], page: 1, page_size: 20, total: 0, pages: 0 })
    render(<ExcelSyncPage />)

    expect(
      await screen.findByText('لا تملك صلاحية التصدير.'),
    ).toBeInTheDocument()
    expect(screen.getByText('لا تملك صلاحية الاستيراد.')).toBeInTheDocument()
    expect(screen.getByText('لا تملك صلاحية عرض عمليات الاستيراد.')).toBeInTheDocument()
    expect(screen.queryByText('تصدير إلى إكسل')).not.toBeInTheDocument()
    expect(screen.queryByText('السجل العام')).not.toBeInTheDocument()
  })
})
