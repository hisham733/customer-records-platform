import {
  Activity,
  Database,
  FileSpreadsheet,
  History,
  KeyRound,
  ListChecks,
  Palette,
  ScanLine,
  Settings,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { useAuth, useCan } from '../lib/auth'
import { MORE } from '../lib/strings'

export interface MoreItem {
  key: string
  label: string
  icon: LucideIcon
  to: string
}

export interface MoreGroup {
  key: string
  title: string
  items: MoreItem[]
}

const itemClass =
  'flex min-h-[46px] items-center gap-3 rounded-lg px-3 text-sm font-medium text-v2-ink-2 transition duration-150 hover:bg-v2-muted hover:text-v2-ink'

const sectionLabel = 'px-3 pb-1 pt-3 text-[10px] font-semibold text-v2-ink-3'

export function useMoreSections(): MoreGroup[] {
  const can = useCan()
  const { user } = useAuth()
  const admin = user?.role === 'admin'
  const canViewCustomers = can('customers.view')

  const groups: MoreGroup[] = []

  const records: MoreItem[] = []
  if (can('customers.create')) {
    records.push({
      key: 'add-customer',
      label: MORE.addCustomer,
      icon: UserPlus,
      to: '/customers/new',
    })
  }
  if (canViewCustomers && can('attachments.upload')) {
    records.push({
      key: 'scan',
      label: MORE.scan,
      icon: ScanLine,
      to: '/customers?scan=1',
    })
  }
  if (records.length > 0) {
    groups.push({ key: 'records', title: MORE.records, items: records })
  }

  const tools: MoreItem[] = []
  if (can('excel.export') || can('excel.import')) {
    tools.push({
      key: 'excel',
      label: MORE.excel,
      icon: FileSpreadsheet,
      to: '/excel',
    })
  }
  if (admin) {
    tools.push(
      {
        key: 'quality',
        label: MORE.quality,
        icon: ListChecks,
        to: '/data-quality',
      },
      {
        key: 'activity',
        label: MORE.activity,
        icon: History,
        to: '/activity',
      },
      {
        key: 'backup',
        label: MORE.backup,
        icon: Database,
        to: '/backup',
      },
    )
  }
  if (tools.length > 0) {
    groups.push({ key: 'tools', title: MORE.tools, items: tools })
  }

  if (admin) {
    groups.push({
      key: 'admin',
      title: MORE.admin,
      items: [
        { key: 'users', label: MORE.users, icon: Users, to: '/users' },
        { key: 'settings', label: MORE.settings, icon: Settings, to: '/settings' },
        { key: 'branding', label: MORE.branding, icon: Palette, to: '/branding' },
      ],
    })
  }

  groups.push({
    key: 'account',
    title: MORE.system,
    items: [
      {
        key: 'change-password',
        label: MORE.changePassword,
        icon: KeyRound,
        to: '/change-password',
      },
      { key: 'status', label: MORE.status, icon: Activity, to: '/status' },
    ],
  })

  return groups
}

export default function MoreLinks({ onNavigate }: { onNavigate?: () => void }) {
  const groups = useMoreSections()

  return (
    <div className="space-y-0.5">
      {groups.map((group) => (
        <div key={group.key}>
          <p className={sectionLabel}>{group.title}</p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon
              return (
                <Link key={item.key} to={item.to} onClick={onNavigate} className={itemClass}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.label}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
