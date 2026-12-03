import { FULL_CROP, clampCrop, type CropRect } from './crop'

export function toGray(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const gray = new Uint8Array(width * height)
  for (let index = 0, offset = 0; index < gray.length; index += 1, offset += 4) {
    gray[index] = Math.round(
      0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2],
    )
  }
  return gray
}

export function otsuThreshold(gray: Uint8Array | Uint8ClampedArray): number {
  const histogram = new Uint32Array(256)
  for (const value of gray) {
    histogram[value] += 1
  }
  const total = gray.length
  let sum = 0
  for (let index = 0; index < 256; index += 1) {
    sum += index * histogram[index]
  }
  let sumBackground = 0
  let weightBackground = 0
  let bestVariance = -1
  let threshold = 127
  for (let index = 0; index < 256; index += 1) {
    weightBackground += histogram[index]
    if (weightBackground === 0) continue
    const weightForeground = total - weightBackground
    if (weightForeground === 0) break
    sumBackground += index * histogram[index]
    const meanBackground = sumBackground / weightBackground
    const meanForeground = (sum - sumBackground) / weightForeground
    const variance =
      weightBackground *
      weightForeground *
      (meanBackground - meanForeground) *
      (meanBackground - meanForeground)
    if (variance > bestVariance) {
      bestVariance = variance
      threshold = index
    }
  }
  return threshold
}

function longestRun(
  scores: Float32Array,
  minimum: number,
): { start: number; end: number } | null {
  let best: { start: number; end: number } | null = null
  let start = -1
  for (let index = 0; index < scores.length; index += 1) {
    if (scores[index] >= minimum) {
      if (start < 0) start = index
    } else if (start >= 0) {
      if (best === null || index - start > best.end - best.start) {
        best = { start, end: index }
      }
      start = -1
    }
  }
  if (start >= 0) {
    const end = scores.length
    if (best === null || end - start > best.end - best.start) {
      best = { start, end }
    }
  }
  return best
}

export function detectCropFromGray(
  gray: Uint8Array,
  width: number,
  height: number,
): CropRect {
  if (width <= 0 || height <= 0) {
    return { ...FULL_CROP }
  }
  const threshold = otsuThreshold(gray)
  const rowScores = new Float32Array(height)
  const columnScores = new Float32Array(width)
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    for (let x = 0; x < width; x += 1) {
      if (gray[row + x] > threshold) {
        rowScores[y] += 1
        columnScores[x] += 1
      }
    }
  }
  for (let y = 0; y < height; y += 1) rowScores[y] /= width
  for (let x = 0; x < width; x += 1) columnScores[x] /= height

  const rows = longestRun(rowScores, 0.35)
  const columns = longestRun(columnScores, 0.35)
  if (rows === null || columns === null) {
    return { ...FULL_CROP }
  }

  const marginX = 0.01
  const marginY = 0.01
  const crop = clampCrop({
    x: Math.max(0, columns.start / width - marginX),
    y: Math.max(0, rows.start / height - marginY),
    w: Math.min(1, (columns.end - columns.start) / width + marginX * 2),
    h: Math.min(1, (rows.end - rows.start) / height + marginY * 2),
  })
  if (crop.w < 0.2 || crop.h < 0.2) {
    return { ...FULL_CROP }
  }
  return crop
}

function percentile(histogram: Uint32Array, total: number, fraction: number): number {
  const target = total * fraction
  let accumulated = 0
  for (let index = 0; index < 256; index += 1) {
    accumulated += histogram[index]
    if (accumulated >= target) return index
  }
  return 255
}

function sharpenGray(gray: Uint8Array, width: number, height: number): Uint8Array {
  const output = new Uint8Array(gray.length)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        output[index] = gray[index]
        continue
      }
      const value =
        5 * gray[index] -
        gray[index - 1] -
        gray[index + 1] -
        gray[index - width] -
        gray[index + width]
      output[index] = Math.max(0, Math.min(255, value))
    }
  }
  return output
}

export function enhanceGray(
  gray: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const histogram = new Uint32Array(256)
  for (const value of gray) {
    histogram[value] += 1
  }
  const low = percentile(histogram, gray.length, 0.05)
  const high = percentile(histogram, gray.length, 0.9)
  const span = Math.max(1, high - low)
  const leveled = new Uint8Array(gray.length)
  for (let index = 0; index < gray.length; index += 1) {
    const scaled = ((gray[index] - low) / span) * 255
    let value = scaled
    if (value < 20) value = 0
    else if (value > 238) value = 255
    leveled[index] = Math.max(0, Math.min(255, Math.round(value)))
  }
  return sharpenGray(leveled, width, height)
}

export function enhanceImageData(image: ImageData): ImageData {
  const gray = toGray(image.data, image.width, image.height)
  const enhanced = enhanceGray(gray, image.width, image.height)
  const output = new ImageData(image.width, image.height)
  for (let index = 0, offset = 0; index < enhanced.length; index += 1, offset += 4) {
    output.data[offset] = enhanced[index]
    output.data[offset + 1] = enhanced[index]
    output.data[offset + 2] = enhanced[index]
    output.data[offset + 3] = 255
  }
  return output
}

export function detectCropFromCanvas(
  canvas: HTMLCanvasElement,
  maxSide = 240,
): CropRect {
  try {
    const scale = Math.min(1, maxSide / Math.max(canvas.width, canvas.height))
    const width = Math.max(1, Math.round(canvas.width * scale))
    const height = Math.max(1, Math.round(canvas.height * scale))
    const small = document.createElement('canvas')
    small.width = width
    small.height = height
    const context = small.getContext('2d', { willReadFrequently: true })
    if (context === null) return { ...FULL_CROP }
    context.drawImage(canvas, 0, 0, width, height)
    const data = context.getImageData(0, 0, width, height)
    return detectCropFromGray(toGray(data.data, width, height), width, height)
  } catch {
    return { ...FULL_CROP }
  }
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('تعذر قراءة صورة الصفحة.'))
    image.src = dataUrl
  })
}

export async function detectCropFromDataUrl(dataUrl: string): Promise<CropRect> {
  try {
    const image = await loadImage(dataUrl)
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context === null) return { ...FULL_CROP }
    context.drawImage(image, 0, 0)
    return detectCropFromCanvas(canvas)
  } catch {
    return { ...FULL_CROP }
  }
}
