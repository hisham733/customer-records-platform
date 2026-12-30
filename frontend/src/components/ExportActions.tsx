import { useState } from 'react'

import {
  REGISTER_COLUMNS,
  downloadRegisterExport,
  type RegisterColumn,
} from '../lib/excel'
import { errorMessage } from '../lib/errorMessages'
import Button from './ui/Button'
import ExportButton from './ExportButton'

const ALL_COLUMNS = REGISTER_COLUMNS.map((column) => column.key)

export default function ExportActions() {
  const [selected, setSelected] = useState<RegisterColumn[]>(ALL_COLUMNS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function toggle(key: RegisterColumn) {
    setSelected((current) =>
      current.includes(key)
        ? current.filter((value) => value !== key)
        : [...current, key],
    )
  }

  async function handleRegisterExport() {
    if (selected.length === 0) return
    const ordered = REGISTER_COLUMNS.filter((column) => selected.includes(column.key)).map(
      (column) => column.key,
    )
    setBusy(true)
    setError(null)
    try {
      await downloadRegisterExport(ordered)
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تصدير السجل العام.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ExportButton />
        <Button
          variant="secondary"
          onClick={() => void handleRegisterExport()}
          disabled={busy || selected.length === 0}
        >
          {busy ? 'جارٍ تجهيز السجل...' : 'السجل العام'}
        </Button>
      </div>

      <fieldset className="rounded-[10px] border border-v2-line p-3">
        <legend className="px-1 text-xs font-semibold text-v2-ink-2">
          أعمدة السجل العام
        </legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {REGISTER_COLUMNS.map((column) => (
            <label
              key={column.key}
              className="inline-flex items-center gap-2 text-sm text-v2-ink-2"
            >
              <input
                type="checkbox"
                checked={selected.includes(column.key)}
                onChange={() => toggle(column.key)}
                className="h-4 w-4 rounded border-v2-line accent-v2-action"
              />
              {column.label}
            </label>
          ))}
        </div>
        <div className="mt-2 flex gap-3 text-xs font-semibold text-v2-action">
          <button
            type="button"
            className="hover:underline"
            onClick={() => setSelected(ALL_COLUMNS)}
          >
            تحديد الكل
          </button>
          <button
            type="button"
            className="hover:underline"
            onClick={() => setSelected([])}
          >
            إلغاء الكل
          </button>
        </div>
        {selected.length === 0 ? (
          <p className="mt-2 text-xs font-medium text-v2-danger">
            اختر عموداً واحداً على الأقل.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-2 text-sm font-medium text-v2-danger">
            {error}
          </p>
        ) : null}
      </fieldset>
    </div>
  )
}
