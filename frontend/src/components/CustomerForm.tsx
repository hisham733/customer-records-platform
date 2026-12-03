import { useEffect, useState, type FormEvent } from 'react'

import type { Customer, CustomerCreatePayload } from '../lib/customers'
import { COMMON, FIELDS } from '../lib/strings'
import Button from './ui/Button'
import Card from './ui/Card'
import { Field, inputClass } from './ui/Field'

interface CustomerFormProps {
  initial: Customer | null
  busy: boolean
  error: string | null
  onSubmit: (payload: CustomerCreatePayload) => Promise<void>
  onCancel: () => void
  onDirtyChange?: (dirty: boolean) => void
}

export default function CustomerForm({
  initial,
  busy,
  error,
  onSubmit,
  onCancel,
  onDirtyChange,
}: CustomerFormProps) {
  const [houseNumber, setHouseNumber] = useState(initial?.raw_house_number ?? '')
  const [fullName, setFullName] = useState(initial?.full_name ?? '')
  const [block, setBlock] = useState(initial?.block ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [location, setLocation] = useState(initial?.location ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')

  const initialHouse = initial?.raw_house_number ?? ''
  const initialName = initial?.full_name ?? ''
  const initialBlock = initial?.block ?? ''
  const initialPhone = initial?.phone ?? ''
  const initialLocation = initial?.location ?? ''
  const initialNotes = initial?.notes ?? ''
  const dirty =
    houseNumber !== initialHouse ||
    fullName !== initialName ||
    block !== initialBlock ||
    phone !== initialPhone ||
    location !== initialLocation ||
    notes !== initialNotes

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await onSubmit({
      raw_house_number: houseNumber,
      full_name: fullName.trim(),
      block: block.trim(),
      phone: phone.trim(),
      location: location.trim(),
      notes: notes.trim() ? notes : null,
    })
  }

  return (
    <Card className="p-5">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        <h2 className="font-serif text-xl font-bold text-v2-ink">
          {initial ? 'تعديل العميل' : COMMON.newCustomer}
        </h2>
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
            <input
              id="location"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              maxLength={255}
              className={inputClass}
              autoComplete="off"
            />
          </Field>
        </div>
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
    </Card>
  )
}
