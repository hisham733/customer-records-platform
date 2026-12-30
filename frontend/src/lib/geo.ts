export function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000
}

export function formatCoordinate(value: number): string {
  return value.toFixed(6)
}

export function formatCoordinates(latitude: number, longitude: number): string {
  return `${formatCoordinate(latitude)}, ${formatCoordinate(longitude)}`
}

function isIOS(userAgent: string): boolean {
  if (/iPad|iPhone|iPod/i.test(userAgent)) {
    return true
  }
  return (
    /Macintosh/i.test(userAgent) &&
    typeof navigator !== 'undefined' &&
    navigator.maxTouchPoints > 1
  )
}

export function opensNativeMapApp(
  userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): boolean {
  return isIOS(userAgent) || /Android/i.test(userAgent)
}

export function mapUrl(
  latitude: number,
  longitude: number,
  userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): string {
  const point = `${formatCoordinate(latitude)},${formatCoordinate(longitude)}`
  if (isIOS(userAgent)) {
    return `maps://?ll=${point}&q=${point}`
  }
  if (/Android/i.test(userAgent)) {
    return `geo:${point}?q=${point}`
  }
  return `https://www.openstreetmap.org/?mlat=${formatCoordinate(latitude)}&mlon=${formatCoordinate(longitude)}#map=17/${formatCoordinate(latitude)}/${formatCoordinate(longitude)}`
}
