import { FileSpreadsheet, Home, Menu, ScanLine, Users } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'

import { cn } from '../lib/cn'
import { NAV } from '../lib/strings'

const items = [
  {
    key: 'customers',
    to: '/customers',
    label: NAV.customers,
    icon: Users,
    match: (path: string, search: string) =>
      path === '/customers' && !search.includes('scan=1'),
  },
  {
    key: 'home',
    to: '/',
    label: 'الرئيسية',
    icon: Home,
    match: (path: string) => path === '/',
  },
  {
    key: 'scan',
    to: '/customers?scan=1',
    label: NAV.scan,
    icon: ScanLine,
    match: (_path: string, search: string) => search.includes('scan=1'),
  },
  {
    key: 'excel',
    to: '/excel',
    label: NAV.excel,
    icon: FileSpreadsheet,
    match: (path: string) => path.startsWith('/excel'),
  },
]

export default function BottomNav({ onMore }: { onMore: () => void }) {
  const location = useLocation()

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-v2-line bg-v2-card/95 backdrop-blur lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1">
        {items.map((item) => {
          const active = item.match(location.pathname, location.search)
          const Icon = item.icon

          if (item.key === 'scan') {
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className="flex flex-col items-center"
              >
                <span className="-mt-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-v2-action text-v2-on-action shadow-v2-md transition duration-150 active:scale-95">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <span
                  className={cn(
                    'mt-0.5 text-[10px] font-medium',
                    active ? 'text-v2-action' : 'text-v2-ink-3',
                  )}
                >
                  {item.label}
                </span>
              </Link>
            )
          }

          return (
            <Link
              key={item.key}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-medium transition duration-150',
                active ? 'text-v2-action' : 'text-v2-ink-3 hover:text-v2-ink',
              )}
            >
              <span
                className={cn('mb-0.5 h-0.5 w-6 rounded-full', active ? 'bg-v2-action' : 'bg-transparent')}
              />
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
              {item.label}
            </Link>
          )
        })}

        <button
          type="button"
          onClick={onMore}
          className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[10px] font-medium text-v2-ink-3 transition duration-150 hover:text-v2-ink"
        >
          <span className="mb-0.5 h-0.5 w-6 rounded-full bg-transparent" />
          <Menu className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          {NAV.more}
        </button>
      </div>
    </nav>
  )
}
