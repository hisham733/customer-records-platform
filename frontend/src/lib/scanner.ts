import { FULL_CROP, type CropRect } from './crop'

export interface ScanPage {
  id: string
  dataUrl: string
  width: number
  height: number
  crop: CropRect
  enhance: boolean
}

export function newScanPage(
  id: string,
  dataUrl: string,
  width: number,
  height: number,
): ScanPage {
  return { id, dataUrl, width, height, crop: { ...FULL_CROP }, enhance: false }
}

export function appendPage(pages: ScanPage[], page: ScanPage): ScanPage[] {
  return [...pages, page]
}

export function removePage(pages: ScanPage[], id: string): ScanPage[] {
  return pages.filter((page) => page.id !== id)
}

export function movePage(pages: ScanPage[], id: string, direction: -1 | 1): ScanPage[] {
  const index = pages.findIndex((page) => page.id === id)
  if (index < 0) {
    return pages
  }
  const target = index + direction
  if (target < 0 || target >= pages.length) {
    return pages
  }
  const next = [...pages]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

export function updatePage(
  pages: ScanPage[],
  id: string,
  changes: Partial<Pick<ScanPage, 'crop' | 'enhance'>>,
): ScanPage[] {
  return pages.map((page) => (page.id === id ? { ...page, ...changes } : page))
}

export function canSave(pages: ScanPage[]): boolean {
  return pages.length > 0
}
