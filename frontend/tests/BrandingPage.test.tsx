import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_BRANDING } from '../src/lib/branding'
import { saveBranding } from '../src/lib/brandingApi'
import BrandingPage from '../src/pages/BrandingPage'

const applyBranding = vi.fn()
const refresh = vi.fn(async () => undefined)
const toast = vi.fn()
const confirm = vi.fn(async () => true)

vi.mock('../src/lib/branding', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/branding')>()
  return {
    ...actual,
    useBranding: () => ({ branding: DEFAULT_BRANDING, applyBranding, refresh }),
  }
})

vi.mock('../src/lib/dialog', () => ({
  useDialog: () => ({ confirm, prompt: vi.fn(), toast }),
}))

vi.mock('../src/lib/brandingApi', () => ({
  saveBranding: vi.fn(async () => DEFAULT_BRANDING),
  resetBranding: vi.fn(async () => undefined),
}))

vi.mock('../src/lib/brandingIcons', () => ({
  generateBrandingIcons: vi.fn(),
}))

const mockedSave = vi.mocked(saveBranding)

describe('BrandingPage', () => {
  it('saves the chosen accent and explains the home-screen icon step', async () => {
    render(<BrandingPage />)

    expect(screen.getByRole('heading', { name: 'المظهر' })).toBeInTheDocument()
    expect(screen.getByText('لون التمييز')).toBeInTheDocument()
    expect(screen.getByText('الشعار')).toBeInTheDocument()
    expect(screen.getByText(/يجب إزالة التطبيق وإعادة إضافته/)).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('استخدم #3f6b5a'))
    fireEvent.click(screen.getByText('حفظ المظهر'))

    await waitFor(() => expect(mockedSave).toHaveBeenCalled())
    const form = mockedSave.mock.calls[0][0] as FormData
    expect(form.get('accent_color')).toBe('#3f6b5a')
    expect(applyBranding).toHaveBeenCalled()
    expect(toast).toHaveBeenCalled()
  })
})
