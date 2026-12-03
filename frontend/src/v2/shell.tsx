import {
  Activity,
  Bell,
  Database,
  FileSpreadsheet,
  Home,
  ListChecks,
  LogOut,
  Menu,
  Palette,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '../lib/cn'
import { Avatar, StatusDot } from './kit'

export type NavKey =
  | 'home'
  | 'customers'
  | 'excel'
  | 'status'
  | 'activity'
  | 'quality'
  | 'backup'
  | 'users'
  | 'settings'
  | 'branding'

const MAIN_NAV: { key: NavKey; label: string; icon: LucideIcon }[] = [
  { key: 'home', label: 'الرئيسية', icon: Home },
  { key: 'customers', label: 'العملاء', icon: Users },
  { key: 'excel', label: 'إكسل', icon: FileSpreadsheet },
]

const ADMIN_NAV: { key: NavKey; label: string; icon: LucideIcon }[] = [
  { key: 'status', label: 'الحالة', icon: Activity },
  { key: 'activity', label: 'النشاط', icon: ListChecks },
  { key: 'quality', label: 'جودة البيانات', icon: ListChecks },
  { key: 'backup', label: 'النسخ الاحتياطي', icon: Database },
  { key: 'users', label: 'المستخدمون', icon: Users },
  { key: 'settings', label: 'الإعدادات', icon: Settings },
  { key: 'branding', label: 'المظهر', icon: Palette },
]

export function LogoMark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#FBF9F4] ring-1 ring-black/5',
        size === 'lg' ? 'h-12 w-12' : 'h-10 w-10',
      )}
    >
      <img
        src="/api/branding/logo.png?v=1"
        alt="شعار سجل العملاء"
        className="h-full w-full object-contain p-1"
      />
    </span>
  )
}

function NavItem({
  icon: Icon,
  label,
  active,
}: {
  icon: LucideIcon
  label: string
  active: boolean
}) {
  return (
    <li>
      <span
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-h-[40px] items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition duration-150',
          active
            ? 'bg-v2-action text-v2-on-action shadow-v2-sm'
            : 'text-v2-ink-2 hover:bg-v2-muted hover:text-v2-ink',
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        {label}
      </span>
    </li>
  )
}

export function Sidebar({ active = 'home' }: { active?: NavKey }) {
  return (
    <aside className="hidden w-[264px] shrink-0 flex-col border-e border-v2-line bg-v2-page lg:flex">
      <div className="flex items-center gap-3 px-5 py-5">
        <LogoMark />
        <div className="min-w-0">
          <p className="truncate font-serif text-base font-bold text-v2-ink">سجل العملاء</p>
          <p className="text-[11px] text-v2-ink-3">شبكة المكتب</p>
        </div>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2" aria-label="التنقل الرئيسي">
        <div>
          <p className="px-3 pb-1 text-[10px] font-semibold text-v2-ink-3">العمل</p>
          <ul className="space-y-0.5">
            {MAIN_NAV.map((item) => (
              <NavItem key={item.key} icon={item.icon} label={item.label} active={active === item.key} />
            ))}
          </ul>
        </div>
        <div>
          <p className="px-3 pb-1 text-[10px] font-semibold text-v2-ink-3">الإدارة</p>
          <ul className="space-y-0.5">
            {ADMIN_NAV.map((item) => (
              <NavItem key={item.key} icon={item.icon} label={item.label} active={active === item.key} />
            ))}
          </ul>
        </div>
      </nav>

      <div className="border-t border-v2-line p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name="أحمد علي" size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-v2-ink">أحمد علي</p>
            <p className="text-[11px] text-v2-ink-3">مدير النظام</p>
          </div>
          <LogOut className="h-4 w-4 text-v2-ink-3" aria-hidden="true" />
        </div>
      </div>
    </aside>
  )
}

export function AppBar({ title, subtitle }: { title?: string; subtitle?: string }) {
  return (
    <header className="sticky top-0 z-20 border-b border-v2-line bg-v2-page/85 backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          {title ? (
            <p className="truncate font-serif text-lg font-bold leading-tight text-v2-ink">{title}</p>
          ) : null}
          {subtitle ? <p className="truncate text-xs text-v2-ink-3">{subtitle}</p> : null}
        </div>

        <div className="hidden h-9 w-64 items-center gap-2 rounded-[10px] border border-v2-line bg-v2-card px-3 text-xs text-v2-ink-3 md:flex">
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="truncate">ابحث عن عميل أو مستند…</span>
          <span className="ms-auto rounded border border-v2-line px-1 text-[10px]">⌘K</span>
        </div>

        <StatusDot tone="ok" className="hidden sm:inline-flex">
          متصل
        </StatusDot>

        <button
          type="button"
          aria-label="الإشعارات"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-v2-ink-2 transition hover:bg-v2-muted"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          <span className="absolute end-2 top-2 h-1.5 w-1.5 rounded-full bg-v2-danger" />
        </button>

        <Avatar name="أحمد علي" size="sm" />
      </div>
    </header>
  )
}

function MobileItem({
  icon: Icon,
  label,
  active,
}: {
  icon: LucideIcon
  label: string
  active: boolean
}) {
  return (
    <span
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium',
        active ? 'text-v2-action' : 'text-v2-ink-3',
      )}
    >
      <span className={cn('mb-0.5 h-0.5 w-6 rounded-full', active ? 'bg-v2-action' : 'bg-transparent')} />
      <Icon className="h-5 w-5" aria-hidden="true" />
      {label}
    </span>
  )
}

export function MobileNav({ active = 'home' }: { active?: NavKey }) {
  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="sticky bottom-0 z-20 border-t border-v2-line bg-v2-card/95 backdrop-blur lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1">
        <MobileItem icon={Home} label="الرئيسية" active={active === 'home'} />
        <MobileItem icon={Users} label="العملاء" active={active === 'customers'} />
        <div className="flex flex-col items-center">
          <button
            type="button"
            aria-label="مسح مستند"
            className="-mt-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-v2-action text-v2-on-action shadow-v2-md transition duration-150 active:scale-95"
          >
            <ScanLine className="h-6 w-6" aria-hidden="true" />
          </button>
          <span className="mt-0.5 text-[10px] font-medium text-v2-ink-3">مسح</span>
        </div>
        <MobileItem icon={FileSpreadsheet} label="إكسل" active={active === 'excel'} />
        <MobileItem icon={Menu} label="المزيد" active={false} />
      </div>
    </nav>
  )
}

export function AppFrame({
  active = 'home',
  title,
  subtitle,
  children,
}: {
  active?: NavKey
  title?: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <div className="flex h-[760px] overflow-hidden rounded-xl border border-v2-line bg-v2-page shadow-v2-lg">
      <Sidebar active={active} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppBar title={title} subtitle={subtitle} />
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">{children}</div>
        <MobileNav active={active} />
      </div>
    </div>
  )
}

export function SecureNote() {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-v2-ink-3">
      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
      اتصال محلي مشفّر
    </span>
  )
}
