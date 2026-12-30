import { ExternalLink, MapPinned } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'

import type { Customer, CustomerCreatePayload } from '../lib/customers'
import { formatCoordinates, roundCoordinate } from '../lib/geo'
import MapLink from './MapLink'
import { COMMON, FIELDS } from '../lib/strings'
import Button from './ui/Button'
import Card from './ui/Card'
import { Field, inputClass } from './ui/Field'

const LocationPickerMap = lazy(() => import('./LocationPickerMap'))

interface CustomerFormProps {
  initial: Customer | null
  busy: boolean
  error: string | null
  onSubmit: (payload: CustomerCreatePayload) => Promise<void>
  onCancel: () => void
  onDirtyChange?: (dirty: boolean) => void
  embedded?: boolean
}

export default function CustomerForm({
  initial,
  busy,
  error,
  onSubmit,
  onCancel,
  onDirtyChange,
  embedded = false,
}: CustomerFormProps) {
  const [houseNumber, setHouseNumber] = useState(initial?.raw_house_number ?? '')
  const [fullName, setFullName] = useState(initial?.full_name ?? '')
  const [block, setBlock] = useState(initial?.block ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [location, setLocation] = useState(initial?.location ?? '')
  const [latitude, setLatitude] = useState<number | null>(initial?.latitude ?? null)
  const [longitude, setLongitude] = useState<number | null>(initial?.longitude ?? null)
  const [mapOpen, setMapOpen] = useState(false)
  const [notes, setNotes] = useState(initial?.notes ?? '')

  const initialHouse = initial?.raw_house_number ?? ''
  const initialName = initial?.full_name ?? ''
  const initialBlock = initial?.block ?? ''
  const initialPhone = initial?.phone ?? ''
  const initialLocation = initial?.location ?? ''
  const initialLatitude = initial?.latitude ?? null
  const initialLongitude = initial?.longitude ?? null
  const initialNotes = initial?.notes ?? ''
  const hasCoordinates = latitude !== null && longitude !== null
  const dirty =
    houseNumber !== initialHouse ||
    fullName !== initialName ||
    block !== initialBlock ||
    phone !== initialPhone ||
    location !== initialLocation ||
    latitude !== initialLatitude ||
    longitude !== initialLongitude ||
    notes !== initialNotes

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  function clearCoordinates() {
    setLatitude(null)
    setLongitude(null)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await onSubmit({
      raw_house_number: houseNumber,
      full_name: fullName.trim(),
      block: block.trim(),
      phone: phone.trim(),
      location: location.trim(),
      latitude: hasCoordinates ? latitude : null,
      longitude: hasCoordinates ? longitude : null,
      notes: notes.trim() ? notes : null,
    })
  }

  const form = (
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        {embedded ? null : (
          <h2 className="font-serif text-xl font-bold text-v2-ink">
            {initial ? 'تعديل العميل' : COMMON.newCustomer}
          </h2>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={FIELDS.name} htmlFor="full-name">
            <input
              id="full-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
              maxLength={255}
              className={inputClass}
              autoComplete="off"
            />
          </Field>
          <Field label={FIELDS.block} htmlFor="block">
            <input
              id="block"
              value={block}
              onChange={(event) => setBlock(event.target.value)}
              required
              maxLength={100}
              className={inputClass}
              autoComplete="off"
            />
          </Field>
          <Field label={FIELDS.housing} htmlFor="house-number" hint="أرقام وشرطات فقط">
            <input
              id="house-number"
              value={houseNumber}
              onChange={(event) => setHouseNumber(event.target.value)}
              required
              maxLength={100}
              className={`${inputClass} font-mono`}
              dir="ltr"
              autoComplete="off"
            />
          </Field>
          <Field
            label={FIELDS.phone}
            htmlFor="phone"
            hint="9 أرقام للجوال، أو 6-8 للأرضي، ولا يبدأ بصفر."
          >
            <input
              id="phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              maxLength={20}
              className={`${inputClass} font-mono`}
              dir="ltr"
              autoComplete="tel"
            />
          </Field>
          <Field label={FIELDS.location} htmlFor="location">
            <div className="space-y-2">
              <input
                id="location"
                value={location}
                onChange={(event) => setLocation(event.target.value)}
                maxLength={255}
                className={inputClass}
                autoComplete="off"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setMapOpen(true)}
                >
                  <MapPinned className="h-4 w-4" aria-hidden="true" />
                  اختيار من الخريطة
                </Button>
                {hasCoordinates ? (
                  <>
                    <MapLink
                      latitude={latitude}
                      longitude={longitude}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] px-2 text-xs font-semibold text-v2-action hover:bg-v2-muted"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      فتح في الخرائط
                    </MapLink>
                    <button
                      type="button"
                      onClick={clearCoordinates}
                      className="text-xs font-semibold text-v2-danger hover:underline"
                    >
                      مسح الموقع
                    </button>
                  </>
                ) : null}
              </div>
              {hasCoordinates ? (
                <div className="rounded-lg border border-v2-line bg-v2-muted/40 p-2 text-xs">
                  <p className="font-semibold text-v2-ink">الإحداثيات</p>
                  <p dir="ltr" className="mt-0.5 font-mono text-v2-ink-2">
                    {formatCoordinates(latitude, longitude)}
                  </p>
                </div>
              ) : null}
            </div>
          </Field>
        </div>
        {mapOpen ? (
          <Suspense fallback={null}>
            <LocationPickerMap
              open
              initialLatitude={latitude}
              initialLongitude={longitude}
              onClose={() => setMapOpen(false)}
              onConfirm={(selectedLatitude, selectedLongitude) => {
                setLatitude(roundCoordinate(selectedLatitude))
                setLongitude(roundCoordinate(selectedLongitude))
                setMapOpen(false)
              }}
            />
          </Suspense>
        ) : null}
        <Field label={FIELDS.notes} htmlFor="notes">
          <textarea
            id="notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            className={inputClass}
          />
        </Field>
        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="submit" disabled={busy}>
            {busy ? COMMON.saving : 'حفظ العميل'}
          </Button>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            {COMMON.cancel}
          </Button>
        </div>
      </form>
  )

  if (embedded) {
    return form
  }

  return <Card className="p-5">{form}</Card>
}
