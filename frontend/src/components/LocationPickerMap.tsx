import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { LocateFixed } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { formatCoordinates, roundCoordinate } from '../lib/geo'
import MapLink from './MapLink'
import Button from './ui/Button'
import Sheet from './ui/Sheet'

interface Props {
  open: boolean
  initialLatitude: number | null
  initialLongitude: number | null
  onClose: () => void
  onConfirm: (latitude: number, longitude: number) => void
}

interface Point {
  lat: number
  lng: number
}

const CENTER_KEY = 'records:location-picker-center'
const FALLBACK_CENTER: [number, number] = [20, 0]

const MARKER_ICON = L.divIcon({
  className: '',
  html: '<span style="display:block;width:18px;height:18px;background:#a84a26;border:3px solid #fff;border-radius:9999px;box-shadow:0 1px 4px rgba(0,0,0,.45)"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

function readCenter(): [number, number] {
  try {
    const raw = window.localStorage.getItem(CENTER_KEY)
    if (!raw) return FALLBACK_CENTER
    const parsed = JSON.parse(raw) as { lat?: unknown; lng?: unknown }
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lng === 'number' &&
      Math.abs(parsed.lat) <= 90 &&
      Math.abs(parsed.lng) <= 180
    ) {
      return [parsed.lat, parsed.lng]
    }
  } catch {
    // ignore malformed local state
  }
  return FALLBACK_CENTER
}

export default function LocationPickerMap({
  open,
  initialLatitude,
  initialLongitude,
  onClose,
  onConfirm,
}: Props) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const [position, setPosition] = useState<Point | null>(
    initialLatitude !== null && initialLongitude !== null
      ? { lat: initialLatitude, lng: initialLongitude }
      : null,
  )
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const placeMarker = useCallback((lat: number, lng: number) => {
    const map = mapRef.current
    if (!map) return
    if (!markerRef.current) {
      const marker = L.marker([lat, lng], { draggable: true, icon: MARKER_ICON }).addTo(map)
      marker.on('dragend', () => {
        const next = marker.getLatLng()
        setPosition({ lat: roundCoordinate(next.lat), lng: roundCoordinate(next.lng) })
      })
      markerRef.current = marker
    } else {
      markerRef.current.setLatLng([lat, lng])
    }
    setPosition({ lat: roundCoordinate(lat), lng: roundCoordinate(lng) })
  }, [])

  useEffect(() => {
    if (!open || !container) return

    const hasInitial = initialLatitude !== null && initialLongitude !== null
    const center: [number, number] = hasInitial
      ? [initialLatitude, initialLongitude]
      : readCenter()

    setPosition(hasInitial ? { lat: initialLatitude, lng: initialLongitude } : null)
    setError(null)

    const map = L.map(container, { center, zoom: hasInitial ? 16 : 2 })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)
    mapRef.current = map

    const onClick = (event: L.LeafletMouseEvent) => {
      placeMarker(event.latlng.lat, event.latlng.lng)
    }
    map.on('click', onClick)
    if (hasInitial) {
      placeMarker(initialLatitude, initialLongitude)
    }

    const timer = window.setTimeout(() => map.invalidateSize(), 200)
    return () => {
      window.clearTimeout(timer)
      map.off('click', onClick)
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [open, container, initialLatitude, initialLongitude, placeMarker])

  function useCurrentLocation() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('المتصفح لا يدعم تحديد الموقع.')
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (result) => {
        const lat = roundCoordinate(result.coords.latitude)
        const lng = roundCoordinate(result.coords.longitude)
        mapRef.current?.setView([lat, lng], 16)
        placeMarker(lat, lng)
        setLocating(false)
      },
      (caught) => {
        setError(
          caught.code === caught.PERMISSION_DENIED
            ? 'لم يُسمح بالوصول إلى الموقع. اسمح بالموقع من إعدادات المتصفح.'
            : caught.code === caught.POSITION_UNAVAILABLE
              ? 'تعذر تحديد الموقع. تأكد من تشغيل GPS وحاول مرة أخرى.'
              : 'انتهت مهلة تحديد الموقع. حاول مرة أخرى.',
        )
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  function confirm() {
    if (!position) return
    try {
      window.localStorage.setItem(CENTER_KEY, JSON.stringify(position))
    } catch {
      // storing the last centre is optional
    }
    onConfirm(position.lat, position.lng)
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title="اختيار الموقع من الخريطة"
      description="اسحب الدبوس أو اضغط على الخريطة لتحديد الموقع."
      className="sm:max-w-2xl"
    >
      <div className="space-y-3">
        <div
          ref={setContainer}
          className="h-[40dvh] min-h-[240px] w-full overflow-hidden rounded-xl border border-v2-line"
        />
        <p className="text-[11px] text-v2-ink-3">
          تحتاج الخريطة إلى إنترنت لتحميل البلاطات. زر «موقعي الحالي» يعمل بدون إنترنت.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={useCurrentLocation}
            disabled={locating}
          >
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            {locating ? 'جارٍ تحديد الموقع...' : 'موقعي الحالي'}
          </Button>
          <Button type="button" size="sm" onClick={confirm} disabled={!position}>
            تأكيد الموقع
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            إلغاء
          </Button>
        </div>
        {position ? (
          <p dir="ltr" className="text-xs text-v2-ink-2">
            {formatCoordinates(position.lat, position.lng)}
          </p>
        ) : (
          <p className="text-xs text-v2-ink-3">لم يتم تحديد موقع بعد.</p>
        )}
        {position ? (
          <MapLink
            latitude={position.lat}
            longitude={position.lng}
            className="inline-flex text-xs font-semibold text-v2-action hover:underline"
          >
            فتح في الخرائط
          </MapLink>
        ) : null}
        {error ? (
          <p role="alert" className="text-xs font-medium text-v2-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Sheet>
  )
}
