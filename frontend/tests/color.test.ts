import { describe, expect, it } from 'vitest'

import {
  contrastRatio,
  deriveDarkAccent,
  LIGHT_SURFACE,
  readableContrast,
  validateAccent,
} from '../src/lib/color'

describe('branding color math', () => {
  it('accepts the default warm accent and derives a dark variant', () => {
    expect(validateAccent('#a84a26')).toBeNull()
    expect(deriveDarkAccent('#a84a26')).toBe('#be775c')
    expect(contrastRatio('#a84a26', LIGHT_SURFACE)).toBeGreaterThanOrEqual(4.5)
    expect(readableContrast('#a84a26')).toBe('#fff9f0')
  })

  it('rejects malformed and low-contrast values', () => {
    expect(validateAccent('#12345')).not.toBeNull()
    expect(validateAccent('#ffff00')).not.toBeNull()
  })

  it('accepts the warm presets', () => {
    for (const preset of ['#a84a26', '#8c5a2b', '#5f6b35', '#3f6b5a', '#7a3e48', '#2f4f6f']) {
      expect(validateAccent(preset)).toBeNull()
    }
  })
})
