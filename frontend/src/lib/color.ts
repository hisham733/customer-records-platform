export const LIGHT_SURFACE = '#f7f1e6'
export const DARK_SURFACE = '#27211c'
export const LIGHT_TEXT = '#fff9f0'
export const DARK_TEXT = '#1e1915'

export function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '')
  if (cleaned.length !== 6) {
    return [0, 0, 0]
  }
  return [
    Number.parseInt(cleaned.slice(0, 2), 16),
    Number.parseInt(cleaned.slice(2, 4), 16),
    Number.parseInt(cleaned.slice(4, 6), 16),
  ]
}

export function rgbRaw(hex: string): string {
  return hexToRgb(hex).join(' ')
}

function linear(channel: number): number {
  const normalized = channel / 255
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(hex: string): number {
  const [red, green, blue] = hexToRgb(hex)
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
}

export function contrastRatio(first: string, second: string): number {
  const [brighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort(
    (left, right) => right - left,
  )
  return (brighter + 0.05) / (darker + 0.05)
}

export function readableContrast(accent: string): string {
  return contrastRatio(accent, LIGHT_TEXT) >= contrastRatio(accent, DARK_TEXT)
    ? LIGHT_TEXT
    : DARK_TEXT
}

export function deriveDarkAccent(accent: string): string {
  if (contrastRatio(accent, DARK_SURFACE) >= 4.5) {
    return accent
  }
  const [red, green, blue] = hexToRgb(accent)
  for (let percent = 1; percent <= 100; percent += 1) {
    const candidate = [red, green, blue].map((channel) =>
      Math.round(channel + ((255 - channel) * percent) / 100),
    )
    const value = `#${candidate.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
    if (contrastRatio(value, DARK_SURFACE) >= 4.5) {
      return value
    }
  }
  return '#ffffff'
}

export function validateAccent(value: string): string | null {
  const hex = value.trim().toLowerCase()
  if (!/^#[0-9a-f]{6}$/.test(hex)) {
    return 'استخدم لوناً سداسياً، مثل #A84A26.'
  }
  if (contrastRatio(hex, LIGHT_SURFACE) < 4.5) {
    return 'هذا اللون فاتح جداً للقراءة على الخلفية الدافئة. اختر درجة أغمق.'
  }
  const dark = deriveDarkAccent(hex)
  if (contrastRatio(dark, DARK_SURFACE) < 4.5) {
    return 'لا يمكن جعل هذا اللون مقروءاً في المظهر الداكن. اختر درجة مختلفة.'
  }
  return null
}
