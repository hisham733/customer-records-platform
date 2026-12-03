export const FILE_EXTENSIONS = [
  { value: '.pdf', label: 'PDF' },
  { value: '.jpg', label: 'JPG' },
  { value: '.jpeg', label: 'JPEG' },
  { value: '.png', label: 'PNG' },
  { value: '.webp', label: 'WebP' },
  { value: '.tif', label: 'TIFF (tif)' },
  { value: '.tiff', label: 'TIFF (tiff)' },
  { value: '.doc', label: 'Word (doc)' },
  { value: '.docx', label: 'Word (docx)' },
  { value: '.xls', label: 'Excel (xls)' },
  { value: '.xlsx', label: 'Excel (xlsx)' },
] as const

export const DEFAULT_EXTENSIONS: string[] = FILE_EXTENSIONS.map((item) => item.value)

export function extensionLabel(extension: string): string {
  return FILE_EXTENSIONS.find((item) => item.value === extension)?.label ?? extension
}

export function acceptFor(extensions: string[]): string {
  return extensions.join(',')
}
