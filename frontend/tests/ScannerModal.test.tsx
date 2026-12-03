import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import ScannerModal from '../src/components/ScannerModal'
import { appendPage, movePage, newScanPage, removePage } from '../src/lib/scanner'

describe('scanner page state', () => {
  const first = newScanPage('1', 'data:image/jpeg;base64,aaa', 100, 200)
  const second = newScanPage('2', 'data:image/jpeg;base64,bbb', 100, 200)
  const third = newScanPage('3', 'data:image/jpeg;base64,ccc', 100, 200)

  it('appends pages in capture order', () => {
    const pages = appendPage(appendPage([], first), second)
    expect(pages.map((page) => page.id)).toEqual(['1', '2'])
  })

  it('reorders pages', () => {
    const pages = movePage([first, second, third], '2', -1)
    expect(pages.map((page) => page.id)).toEqual(['2', '1', '3'])
  })

  it('removes a page', () => {
    expect(removePage([first, second], '1').map((page) => page.id)).toEqual(['2'])
  })
})

describe('ScannerModal without a camera', () => {
  it('explains when the camera is unavailable', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn(async () => {
          throw new Error('denied')
        }),
      },
      configurable: true,
    })

    render(<ScannerModal customerId="c1" onClose={vi.fn()} onSaved={vi.fn()} />)

    expect(
      await screen.findByText('رُفض الوصول إلى الكاميرا أو لا توجد كاميرا على هذا الجهاز.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'حفظ في PDF واحد' })).toBeDisabled()
  })
})
