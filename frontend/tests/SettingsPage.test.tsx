import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import SettingsPage from '../src/pages/SettingsPage'
import { ApiError } from '../src/lib/api'
import { getAdminSettings, saveSettings } from '../src/lib/settingsApi'

const applySettings = vi.fn()
const toast = vi.fn()

vi.mock('../src/lib/settings', () => ({
  useSettings: () => ({ applySettings }),
}))
vi.mock('../src/lib/dialog', () => ({
  useDialog: () => ({ toast }),
}))
vi.mock('../src/lib/settingsApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/settingsApi')>()
  return { ...actual, getAdminSettings: vi.fn(), saveSettings: vi.fn() }
})

const mockedGet = vi.mocked(getAdminSettings)
const mockedSave = vi.mocked(saveSettings)

const settings = {
  app_name: 'سجل العملاء',
  app_short_name: 'السجل',
  allowed_extensions: ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.doc', '.docx', '.xls', '.xlsx'],
  max_file_size_mb: 30,
  max_file_size_bytes: 31_457_280,
  version: 1,
  updated_at: '2026-11-26T10:00:00Z',
  updated_by: null,
  updated_by_name: null,
}

beforeEach(() => {
  mockedGet.mockReset()
  mockedSave.mockReset()
  applySettings.mockReset()
  toast.mockReset()
  mockedGet.mockResolvedValue(settings)
  mockedSave.mockResolvedValue({ ...settings, version: 2, max_file_size_mb: 5 })
})

describe('SettingsPage', () => {
  it('loads, edits and saves the Arabic settings', async () => {
    render(<SettingsPage />)
    expect(await screen.findByLabelText(/اسم التطبيق/)).toHaveValue('سجل العملاء')
    fireEvent.change(screen.getByLabelText(/الحد الأقصى لحجم الملف/), {
      target: { value: '5' },
    })
    fireEvent.click(screen.getByLabelText('Word (doc)'))
    fireEvent.click(screen.getByRole('button', { name: 'حفظ الإعدادات' }))

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith(
        expect.objectContaining({
          max_file_size_mb: 5,
          allowed_extensions: expect.not.arrayContaining(['.doc']),
        }),
      ),
    )
    expect(applySettings).toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith('تم حفظ الإعدادات.')
  })

  it('shows the installed-app warning after a name change', async () => {
    render(<SettingsPage />)
    const name = await screen.findByLabelText(/اسم التطبيق/)
    fireEvent.change(name, { target: { value: 'سجل المكتب' } })
    expect(screen.getByRole('note')).toHaveTextContent('أزله وأعد إضافته')
  })

  it('shows Arabic field errors from the API', async () => {
    mockedSave.mockRejectedValue(
      new ApiError(422, 'validation_error', 'bad', {
        errors: [{ field: 'max_file_size_mb', message: 'الحد الأقصى يجب أن يكون بين 1 و30 م.ب.' }],
      }),
    )
    render(<SettingsPage />)
    await screen.findByLabelText(/اسم التطبيق/)
    fireEvent.click(screen.getByRole('button', { name: 'حفظ الإعدادات' }))
    expect(await screen.findByText('الحد الأقصى يجب أن يكون بين 1 و30 م.ب.')).toBeInTheDocument()
  })
})
