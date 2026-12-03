import { describe, expect, it, vi } from 'vitest'

const { mockDoc } = vi.hoisted(() => {
  const pages: { size: [number, number]; drawImage: ReturnType<typeof vi.fn> }[] = []
  return {
    mockDoc: {
      pages,
      embedJpg: vi.fn(async () => ({})),
      addPage: vi.fn((size: [number, number]) => {
        const page = { size, drawImage: vi.fn() }
        pages.push(page)
        return page
      }),
      save: vi.fn(async () => new Uint8Array([1, 2, 3])),
    },
  }
})

vi.mock('pdf-lib', () => ({
  PDFDocument: { create: vi.fn(async () => mockDoc) },
}))

import { assemblePdf, ScanTooLargeError } from '../src/lib/pdf'

describe('PDF assembly', () => {
  it('preserves page order and dimensions', async () => {
    mockDoc.pages.length = 0
    const blob = await assemblePdf([
      { bytes: new Uint8Array([1]), width: 100, height: 200 },
      { bytes: new Uint8Array([2]), width: 300, height: 400 },
    ])
    expect(blob.type).toBe('application/pdf')
    expect(mockDoc.addPage).toHaveBeenCalledTimes(2)
    expect(mockDoc.addPage.mock.calls[0][0]).toEqual([100, 200])
    expect(mockDoc.addPage.mock.calls[1][0]).toEqual([300, 400])
  })

  it('rejects a document over the configured limit', async () => {
    mockDoc.pages.length = 0
    await expect(
      assemblePdf([{ bytes: new Uint8Array([1]), width: 10, height: 10 }], 2),
    ).rejects.toBeInstanceOf(ScanTooLargeError)
  })

  it('requires at least one page', async () => {
    await expect(assemblePdf([])).rejects.toThrow()
  })
})
