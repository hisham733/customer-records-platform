const AR_LOCALE = 'ar-MY-u-nu-latn'

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(AR_LOCALE).format(value)
}

export function formatBytes(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'غير معروف'
  }
  const units = ['بايت', 'ك.ب', 'م.ب', 'ج.ب', 'ت.ب']
  let size = Math.abs(value)
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024
    unit += 1
  }
  const sign = value < 0 ? '-' : ''
  const digits = unit === 0 ? 0 : 1
  const number = new Intl.NumberFormat(AR_LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(size)
  return `${sign}${number} ${units[unit]}`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) {
    return 'غير معروف'
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return new Intl.DateTimeFormat(AR_LOCALE, { dateStyle: 'medium' }).format(parsed)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) {
    return 'غير معروف'
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  return new Intl.DateTimeFormat(AR_LOCALE, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed)
}

export function formatServerTime(value: string | null | undefined): string {
  return formatDateTime(value)
}

const RELATIVE_STEPS: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
  { unit: 'year', seconds: 31_536_000 },
  { unit: 'month', seconds: 2_592_000 },
  { unit: 'week', seconds: 604_800 },
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3_600 },
  { unit: 'minute', seconds: 60 },
]

export function formatRelativeTime(value: string | null | undefined): string {
  if (!value) {
    return 'غير معروف'
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return value
  }
  const deltaSeconds = (parsed.getTime() - Date.now()) / 1000
  const absolute = Math.abs(deltaSeconds)
  try {
    const formatter = new Intl.RelativeTimeFormat(AR_LOCALE, { numeric: 'auto' })
    if (absolute < 45) {
      return formatter.format(0, 'second')
    }
    for (const step of RELATIVE_STEPS) {
      if (absolute >= step.seconds) {
        return formatter.format(Math.round(deltaSeconds / step.seconds), step.unit)
      }
    }
    return formatter.format(Math.round(deltaSeconds), 'second')
  } catch {
    return formatDateTime(value)
  }
}

export const PART_LABELS: Record<string, string> = {
  backend: 'خدمة التطبيق',
  database: 'قاعدة البيانات',
  attach_store: 'مخزن المستندات',
  legacy_import: 'مجلد الاستيراد القديم',
  frontend: 'واجهة التطبيق',
}

export function partLabel(key: string): string {
  return PART_LABELS[key] ?? key
}
