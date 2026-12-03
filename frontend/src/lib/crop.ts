export interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

export type CropCorner = 'nw' | 'ne' | 'sw' | 'se'

export const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 }
export const MIN_CROP = 0.05

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function clampCrop(rect: CropRect): CropRect {
  const w = clamp(rect.w, MIN_CROP, 1)
  const h = clamp(rect.h, MIN_CROP, 1)
  const x = clamp(rect.x, 0, 1 - w)
  const y = clamp(rect.y, 0, 1 - h)
  return { x, y, w, h }
}

export function moveCrop(rect: CropRect, dx: number, dy: number): CropRect {
  return clampCrop({ ...rect, x: rect.x + dx, y: rect.y + dy })
}

export function resizeCrop(
  rect: CropRect,
  corner: CropCorner,
  dx: number,
  dy: number,
): CropRect {
  let { x, y, w, h } = rect
  if (corner.includes('w')) {
    x += dx
    w -= dx
  } else {
    w += dx
  }
  if (corner.includes('n')) {
    y += dy
    h -= dy
  } else {
    h += dy
  }
  if (w < MIN_CROP) {
    if (corner.includes('w')) x = rect.x + rect.w - MIN_CROP
    w = MIN_CROP
  }
  if (h < MIN_CROP) {
    if (corner.includes('n')) y = rect.y + rect.h - MIN_CROP
    h = MIN_CROP
  }
  return clampCrop({ x, y, w, h })
}

export interface SourceCrop {
  sx: number
  sy: number
  sw: number
  sh: number
}

export function toSourceCrop(rect: CropRect, width: number, height: number): SourceCrop {
  const safe = clampCrop(rect)
  const sx = Math.round(safe.x * width)
  const sy = Math.round(safe.y * height)
  const sw = Math.max(1, Math.round(safe.w * width))
  const sh = Math.max(1, Math.round(safe.h * height))
  return {
    sx: Math.min(sx, Math.max(0, width - 1)),
    sy: Math.min(sy, Math.max(0, height - 1)),
    sw: Math.min(sw, width - sx),
    sh: Math.min(sh, height - sy),
  }
}
