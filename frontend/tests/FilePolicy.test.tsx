import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import UploadDropzone from '../src/components/UploadDropzone'
import { DEFAULT_PUBLIC_SETTINGS } from '../src/lib/settingsApi'

vi.mock('../src/lib/settings', () => ({
  useSettings: () => ({
    settings: { ...DEFAULT_PUBLIC_SETTINGS, allowed_extensions: ['.pdf'], max_file_size_mb: 5 },
  }),
}))

vi.mock('../src/lib/attachments', () => ({
  uploadAttachments: vi.fn(),
}))

describe('file policy surfaces', () => {
  it('shows the active types and limit and filters the picker', () => {
    render(<UploadDropzone customerId="c1" onUploaded={vi.fn()} />)
    expect(screen.getByText(/حتى 5 م\.ب لكل ملف/)).toBeInTheDocument()
    expect(screen.getByText(/PDF/)).toBeInTheDocument()
    expect(screen.getByLabelText('الملفات')).toHaveAttribute('accept', '.pdf')
  })
})
