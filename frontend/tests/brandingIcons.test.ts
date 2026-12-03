import { describe, expect, it } from 'vitest'

import { generateBrandingIcons } from '../src/lib/brandingIcons'

describe('branding icon generation guards', () => {
  it('rejects an unsupported file type', async () => {
    const file = new File(['hello'], 'logo.txt', { type: 'text/plain' })
    await expect(generateBrandingIcons(file)).rejects.toThrow(/PNG أو JPEG أو SVG/)
  })

  it('rejects a logo over 2 MB', async () => {
    const file = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'logo.png', {
      type: 'image/png',
    })
    await expect(generateBrandingIcons(file)).rejects.toThrow(/2 م\.ب/)
  })
})
