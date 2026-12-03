import { describe, expect, it } from 'vitest'

import { detectCropFromGray, enhanceGray, otsuThreshold, toGray } from '../src/lib/scanImage'

function pageOnBackground(width = 100, height = 80): Uint8Array {
  const gray = new Uint8Array(width * height).fill(30)
  for (let y = 10; y < 70; y += 1) {
    for (let x = 20; x < 80; x += 1) {
      gray[y * width + x] = 210
    }
  }
  return gray
}

describe('scan image helpers', () => {
  it('converts RGBA pixels to luminance', () => {
    const data = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255])
    expect(Array.from(toGray(data, 2, 1))).toEqual([255, 0])
  })

  it('finds the paper rectangle inside a darker frame', () => {
    const crop = detectCropFromGray(pageOnBackground(), 100, 80)
    expect(crop.x).toBeCloseTo(0.19, 1)
    expect(crop.y).toBeCloseTo(0.11, 1)
    expect(crop.w).toBeCloseTo(0.62, 1)
    expect(crop.h).toBeCloseTo(0.77, 1)
  })

  it('separates a bright page from a dark background', () => {
    const threshold = otsuThreshold(pageOnBackground())
    expect(threshold).toBeGreaterThanOrEqual(30)
    expect(threshold).toBeLessThan(210)
  })

  it('stretches the page to white and the text to black', () => {
    const enhanced = enhanceGray(pageOnBackground(), 100, 80)
    expect(enhanced.length).toBe(100 * 80)
    expect(Math.max(...enhanced)).toBe(255)
    expect(Math.min(...enhanced)).toBe(0)
  })
})
