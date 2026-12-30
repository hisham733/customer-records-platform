import { useEffect, useState, type FormEvent } from 'react'

import { listAttachments } from '../lib/attachments'
import type { Customer } from '../lib/customers'
import { getCustomer, listCustomers } from '../lib/customers'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { mergeCustomer, type CustomerMergeResult } from '../lib/merge'
import HouseNumber from './HouseNumber'
import Button from './ui/Button'
import Card from './ui/Card'
import { Field, inputClass } from './ui/Field'
import Sheet from './ui/Sheet'

interface Props {
  target: Customer
  open: boolean
  onClose: () => void
  onMerged: (result: CustomerMergeResult) => void
  initialSourceId?: string | null
}

export default function CustomerMergeDialog({
  target,
  open,
  onClose,
  onMerged,
  initialSourceId,
}: Props) {
  const { toast } = useDialog()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Customer[]>([])
  const [selected, setSelected] = useState<Customer | null>(null)
  const [sourceCount, setSourceCount] = useState<number | null>(null)
  const [targetCount, setTargetCount] = useState<number | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (initialSourceId && initialSourceId !== target.id) {
      getCustomer(initialSourceId)
        .then((source) => {
          if (source.id !== target.id) {
            setSelected(source)
            setQuery(source.canonical_house_number)
            setConfirmation('')
          }
        })
        .catch((caught) => setError(errorMessage(caught, 'تعذر تحميل العميل المصدر.')))
    }
    listAttachments(target.id)
      .then((items) => setTargetCount(items.length))
      .catch(() => setTargetCount(null))
  }, [open, target.id, initialSourceId])

  useEffect(() => {
    if (!open || !selected) {
      setSourceCount(null)
      return
    }
    listAttachments(selected.id)
      .then((items) => setSourceCount(items.length))
      .catch(() => setSourceCount(null))
  }, [open, selected])

  async function search(event: FormEvent) {
    event.preventDefault()
    setSearching(true)
    setError(null)
    try {
      const result = await listCustomers({ q: query.trim(), page: 1, pageSize: 10 })
      setResults(result.items.filter((item) => item.id !== target.id))
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر البحث عن العملاء.'))
    } finally {
      setSearching(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!selected) return
    setBusy(true)
    setError(null)
    try {
      const result = await mergeCustomer(target.id, selected.id, confirmation)
      toast('تم دمج العميل.')
      onMerged(result)
      onClose()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر دمج العميل.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose() }} title="دمج عميل في هذا السجل">
      <div className="space-y-4">
        <p className="text-sm text-v2-ink-2">
          سيُحذف السجل المصدر بعد نقل مستنداته وملاحظاته. لا يمكن التراجع.
        </p>

        <form onSubmit={(event) => void search(event)} className="flex gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="ابحث عن العميل المصدر"
            className={inputClass}
            aria-label="ابحث عن العميل المصدر"
          />
          <Button type="submit" variant="secondary" disabled={searching}>
            بحث
          </Button>
        </form>

        {results.length > 0 ? (
          <ul className="max-h-48 space-y-1 overflow-y-auto">
            {results.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => { setSelected(item); setConfirmation('') }}
                  className={`w-full rounded-xl p-2 text-right text-sm ${
                    selected?.id === item.id
                      ? 'bg-brand/10 text-brand'
                      : 'hover:bg-v2-muted dark:hover:bg-v2-muted'
                  }`}
                >
                  <HouseNumber value={item.canonical_house_number} /> · {item.full_name}
                  {item.block ? ` · ${item.block}` : ''}
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        {selected ? (
          <Card className="p-3">
            <p className="text-sm font-semibold">معاينة</p>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-xs text-v2-ink-3">المصدر</dt>
                <dd><HouseNumber value={selected.canonical_house_number} /> · {selected.full_name}</dd>
                <dd className="text-xs text-v2-ink-3">المستندات: {sourceCount ?? '…'}</dd>
                <dd className="text-xs text-v2-ink-3">{selected.notes ? 'له ملاحظات' : 'لا ملاحظات'}</dd>
              </div>
              <div>
                <dt className="text-xs text-v2-ink-3">الهدف</dt>
                <dd><HouseNumber value={target.canonical_house_number} /> · {target.full_name}</dd>
                <dd className="text-xs text-v2-ink-3">المستندات: {targetCount ?? '…'}</dd>
                <dd className="text-xs text-v2-ink-3">{target.notes ? 'له ملاحظات' : 'لا ملاحظات'}</dd>
              </div>
            </dl>
            <p className="mt-2 text-xs text-v2-ink-3">
              ستُضاف ملاحظات المصدر بعد ملاحظات الهدف. قيم الهدف تفوز عند تعارض الحقول الإضافية.
            </p>
          </Card>
        ) : null}

        {selected ? (
          <form onSubmit={(event) => void submit(event)} className="space-y-3">
            <Field label="اكتب البلوك/رقم المنزل للمصدر للتأكيد" htmlFor="merge-confirm">
              <input
                id="merge-confirm"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                placeholder={`${selected.block}/${selected.canonical_house_number}`}
                className={inputClass}
                required
              />
            </Field>
            {error ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p> : null}
            <div className="flex gap-2">
              <Button type="submit" variant="danger" disabled={busy}>
                {busy ? 'جارٍ الدمج...' : 'دمج العميل'}
              </Button>
              <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
                إلغاء
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </Sheet>
  )
}
