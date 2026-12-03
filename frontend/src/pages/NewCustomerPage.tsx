import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import CustomerForm from '../components/CustomerForm'
import { useCan } from '../lib/auth'
import { createCustomer, type CustomerCreatePayload } from '../lib/customers'
import { errorMessage } from '../lib/errorMessages'
import { COMMON } from '../lib/strings'

export default function NewCustomerPage() {
  const navigate = useNavigate()
  const can = useCan()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleCreate(payload: CustomerCreatePayload) {
    setBusy(true)
    setError(null)
    try {
      const customer = await createCustomer(payload)
      navigate(`/customers/${customer.id}`, { replace: true })
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر حفظ العميل. حاول مرة أخرى.'))
    } finally {
      setBusy(false)
    }
  }

  if (!can('customers.create')) {
    return (
      <div className="space-y-4">
        <Link
          className="inline-flex items-center gap-1 text-sm font-medium text-v2-ink-2 hover:text-brand dark:text-v2-ink-3"
          to="/customers"
        >
          <ChevronRight className="h-4 w-4" />
          العودة إلى العملاء
        </Link>
        <p className="rounded-xl bg-v2-card p-4 text-sm text-v2-ink dark:bg-v2-card dark:text-v2-ink">
          {COMMON.noPermission}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Link
        className="inline-flex items-center gap-1 text-sm font-medium text-v2-ink-2 hover:text-brand dark:text-v2-ink-3"
        to="/customers"
      >
        <ChevronRight className="h-4 w-4" />
        العودة إلى العملاء
      </Link>
      <CustomerForm
        initial={null}
        busy={busy}
        error={error}
        onSubmit={handleCreate}
        onCancel={() => navigate('/customers')}
      />
    </div>
  )
}
