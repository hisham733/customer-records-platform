import { useState } from 'react'

import { downloadExport } from '../lib/excel'
import { errorMessage } from '../lib/errorMessages'
import Button from './ui/Button'

export default function ExportButton() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleExport() {
    setBusy(true)
    setError(null)
    try {
      await downloadExport()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر التصدير.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <Button onClick={() => void handleExport()} disabled={busy}>
        {busy ? 'جارٍ تجهيز التصدير...' : 'تصدير إلى إكسل'}
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  )
}
