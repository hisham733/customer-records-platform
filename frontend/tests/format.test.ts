import { describe, expect, it } from 'vitest'

import { formatBytes, formatServerTime, partLabel } from '../src/lib/format'

describe('formatBytes', () => {
  it('formats zero and unknown values', () => {
    expect(formatBytes(0)).toBe('0 بايت')
    expect(formatBytes(null)).toBe('غير معروف')
  })

  it('formats larger values with one decimal', () => {
    expect(formatBytes(1536)).toBe('1.5 ك.ب')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 م.ب')
  })
})

describe('formatServerTime', () => {
  it('returns unknown for missing values', () => {
    expect(formatServerTime(null)).toBe('غير معروف')
  })

  it('returns the original text when unparseable', () => {
    expect(formatServerTime('not-a-date')).toBe('not-a-date')
  })
})

describe('partLabel', () => {
  it('maps known keys and falls back to the key', () => {
    expect(partLabel('database')).toBe('قاعدة البيانات')
    expect(partLabel('mystery')).toBe('mystery')
  })
})
