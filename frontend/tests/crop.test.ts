import { describe, expect, it } from 'vitest'

import {
  FULL_CROP,
  clampCrop,
  moveCrop,
  resizeCrop,
  toSourceCrop,
} from '../src/lib/crop'

describe('crop geometry', () => {
  it('keeps a full crop unchanged', () => {
    expect(clampCrop(FULL_CROP)).toEqual(FULL_CROP)
  })

  it('moves a crop without leaving the page', () => {
    const moved = moveCrop({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, 0.9, 0.9)
    expect(moved.x + moved.w).toBeLessThanOrEqual(1)
    expect(moved.y + moved.h).toBeLessThanOrEqual(1)
  })

  it('enforces a minimum size when resizing', () => {
    const resized = resizeCrop({ x: 0.2, y: 0.2, w: 0.3, h: 0.3 }, 'se', -1, -1)
    expect(resized.w).toBeGreaterThanOrEqual(0.05)
    expect(resized.h).toBeGreaterThanOrEqual(0.05)
  })

  it('resizes from a corner while keeping the opposite corner fixed', () => {
    const resized = resizeCrop({ x: 0.2, y: 0.2, w: 0.4, h: 0.4 }, 'nw', 0.1, 0.1)
    expect(resized.x).toBeCloseTo(0.3)
    expect(resized.y).toBeCloseTo(0.3)
    expect(resized.w).toBeCloseTo(0.3)
    expect(resized.h).toBeCloseTo(0.3)
  })

  it('maps normalized coordinates to source pixels', () => {
    const source = toSourceCrop({ x: 0.25, y: 0.5, w: 0.5, h: 0.5 }, 800, 600)
    expect(source).toEqual({ sx: 200, sy: 300, sw: 400, sh: 300 })
  })

  it('never returns a zero-sized source crop', () => {
    const source = toSourceCrop({ x: 0, y: 0, w: 0.001, h: 0.001 }, 10, 10)
    expect(source.sw).toBeGreaterThanOrEqual(1)
    expect(source.sh).toBeGreaterThanOrEqual(1)
  })
})
