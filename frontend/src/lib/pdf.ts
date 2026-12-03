import { PDFDocument } from 'pdf-lib'

import { toSourceCrop, type CropRect } from './crop'
import { enhanceImageData } from './scanImage'

export const MAX_FILE_BYTES = 31_457_280

export interface PageImage {
  bytes: Uint8Array
  width: number
  height: number
}

export class ScanTooLargeError extends Error {
  constructor(maxBytes: number = MAX_FILE_BYTES) {
    const maxMb = Math.floor(maxBytes / 1_048_576)
    super(`ملف PDF أكبر من الحد النشط (${maxMb} م.ب).`)
    this.name = 'ScanTooLargeError'
  }
}

export async function assemblePdf(
  pages: PageImage[],
  maxBytes: number = MAX_FILE_BYTES,
): Promise<Blob> {
  if (pages.length === 0) {
    throw new Error('يحتاج المسح إلى صفحة واحدة على الأقل.')
  }
  const document = await PDFDocument.create()
  for (const pageImage of pages) {
    const embedded = await document.embedJpg(pageImage.bytes)
    const page = document.addPage([pageImage.width, pageImage.height])
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: pageImage.width,
      height: pageImage.height,
    })
  }
  const bytes = await document.save()
  if (bytes.byteLength > maxBytes) {
    throw new ScanTooLargeError(maxBytes)
  }
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('تعذر قراءة الصفحة الملتقطة.'))
    image.src = dataUrl
  })
}

export async function renderPageToJpeg(
  dataUrl: string,
  crop: CropRect,
  enhance: boolean,
): Promise<PageImage> {
  const image = await loadImage(dataUrl)
  const source = toSourceCrop(crop, image.naturalWidth, image.naturalHeight)

  const canvas = document.createElement('canvas')
  canvas.width = source.sw
  canvas.height = source.sh
  const context = canvas.getContext('2d')
  if (context === null) {
    throw new Error('تعذر على المتصفح تجهيز الصفحة الممسوحة.')
  }
  context.drawImage(
    image,
    source.sx,
    source.sy,
    source.sw,
    source.sh,
    0,
    0,
    source.sw,
    source.sh,
  )
  if (enhance) {
    const pixels = context.getImageData(0, 0, source.sw, source.sh)
    context.putImageData(enhanceImageData(pixels), 0, 0)
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.85),
  )
  if (blob === null) {
    throw new Error('تعذر على المتصفح ترميز الصفحة الممسوحة.')
  }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return { bytes, width: source.sw, height: source.sh }
}
