import { Link, useLocation, useNavigate } from 'react-router-dom'

import type { Customer } from '../lib/customers'
import { formatDate } from '../lib/format'
import HouseNumber from './HouseNumber'
import Card from './ui/Card'

export default function CustomerTable({
  customers,
  scan = false,
}: {
  customers: Customer[]
  scan?: boolean
}) {
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.pathname + location.search

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-v2-card/95 backdrop-blur">
            <tr className="border-b border-v2-line">
              <th scope="col" className="px-4 py-2.5 text-start text-[11px] font-semibold text-v2-ink-3">
                رقم المنزل
              </th>
              <th scope="col" className="px-4 py-2.5 text-start text-[11px] font-semibold text-v2-ink-3">
                البلوك
              </th>
              <th scope="col" className="px-4 py-2.5 text-start text-[11px] font-semibold text-v2-ink-3">
                المالك
              </th>
              <th scope="col" className="px-4 py-2.5 text-start text-[11px] font-semibold text-v2-ink-3">
                ملاحظات
              </th>
              <th scope="col" className="px-4 py-2.5 text-end text-[11px] font-semibold text-v2-ink-3">
                آخر تحديث
              </th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => {
              const path = scan
                ? `/customers/${customer.id}?scan=1`
                : `/customers/${customer.id}`
              return (
                <tr
                  key={customer.id}
                  className="cursor-pointer border-b border-v2-line/70 transition duration-150 last:border-0 hover:bg-v2-muted/60"
                  onClick={(event) => {
                    if (event.target instanceof Element && event.target.closest('a,button')) {
                      return
                    }
                    navigate(path, { state: { from } })
                  }}
                >
                  <td className="px-4 py-3 text-start font-mono text-sm font-semibold">
                    <Link className="text-v2-action underline-offset-2 hover:underline" to={path} state={{ from }}>
                      <HouseNumber value={customer.canonical_house_number} />
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-v2-ink-2">{customer.block ?? ''}</td>
                  <td className="px-4 py-3">
                    <Link
                      className="font-medium text-v2-ink underline-offset-2 hover:text-v2-action hover:underline"
                      to={path}
                      state={{ from }}
                    >
                      {customer.full_name}
                    </Link>
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-v2-ink-2">
                    {customer.notes ?? ''}
                  </td>
                  <td className="px-4 py-3 text-end text-v2-ink-3">
                    {formatDate(customer.updated_at)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
