import { describe, expect, it } from 'vitest'

import { formatCoordinates, mapUrl, opensNativeMapApp, roundCoordinate } from '../src/lib/geo'

const LAT = 24.7136
const LNG = 46.6753

describe('geo helpers', () => {
  it('rounds coordinates to six decimal places', () => {
    expect(roundCoordinate(24.713612345)).toBe(24.713612)
  })

  it('formats coordinates for display', () => {
    expect(formatCoordinates(LAT, LNG)).toBe('24.713600, 46.675300')
  })

  it('uses Apple Maps on iPhone and iPad', () => {
    const url = mapUrl(
      LAT,
      LNG,
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15',
    )
    expect(url).toBe('maps://?ll=24.713600,46.675300&q=24.713600,46.675300')
    expect(mapUrl(LAT, LNG, 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toContain(
      'maps://',
    )
  })

  it('detects native map platforms', () => {
    expect(opensNativeMapApp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5)')).toBe(true)
    expect(opensNativeMapApp('Mozilla/5.0 (Linux; Android 14)')).toBe(true)
    expect(opensNativeMapApp('Mozilla/5.0 (X11; Linux x86_64)')).toBe(false)
  })

  it('keeps the geo scheme on Android', () => {
    expect(mapUrl(LAT, LNG, 'Mozilla/5.0 (Linux; Android 14) Chrome/120')).toBe(
      'geo:24.713600,46.675300?q=24.713600,46.675300',
    )
  })

  it('uses OpenStreetMap on desktop', () => {
    expect(mapUrl(LAT, LNG, 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120')).toContain(
      'openstreetmap.org',
    )
  })
})
