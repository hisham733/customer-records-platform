import {
  Database,
  FileSpreadsheet,
  History,
  Home,
  ListChecks,
  LogOut,
  Palette,
  Settings,
  Table2,
  UserCog,
  Users,
} from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'

import { useAuth } from '../lib/auth'
import { cn } from '../lib/cn'
import { useSearchSync } from '../lib/searchSync'
import { MORE, NAV } from '../lib/strings'
import { Avatar } from '../v2/kit'
import Logo from './ui/Logo'

const navItem = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-[40px] items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition duration-150',
    isActive
      ? 'bg-v2-action text-v2-on-action shadow-v2-sm'
      : 'text-v2-ink-2 hover:bg-v2-muted hover:text-v2-ink',
  )

export default function Sidebar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const { linkFor } = useSearchSync()
  const admin = user?.role === 'admin'

  async function signOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside className="hidden w-[264px] shrink-0 flex-col border-e border-v2-line bg-v2-page lg:flex">
      <div className="flex items-center gap-3 px-5 py-5">
        <Logo size="md" showText />
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2" aria-label="التنقل الرئيسي">
        <div>
          <p className="px-3 pb-1 text-[10px] font-semibold text-v2-ink-3">العمل</p>
          <ul className="space-y-0.5">
            <li>
              <NavLink to="/" end className={navItem}>
                <Home className="h-4 w-4" aria-hidden="true" />
                الرئيسية
              </NavLink>
            </li>
            <li>
              <NavLink to={linkFor('/customers')} className={navItem}>
                <Users className="h-4 w-4" aria-hidden="true" />
                {NAV.customers}
              </NavLink>
            </li>
            <li>
              <NavLink to={linkFor('/table')} className={navItem}>
                <Table2 className="h-4 w-4" aria-hidden="true" />
                {NAV.table}
              </NavLink>
            </li>
            <li>
              <NavLink to={linkFor('/owners')} className={navItem}>
                <UserCog className="h-4 w-4" aria-hidden="true" />
                {NAV.owners}
              </NavLink>
            </li>
            <li>
              <NavLink to="/excel" className={navItem}>
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                {NAV.excel}
              </NavLink>
            </li>
          </ul>
        </div>

        {admin ? (
          <div>
            <p className="px-3 pb-1 text-[10px] font-semibold text-v2-ink-3">الإدارة</p>
            <ul className="space-y-0.5">
              <li>
                <NavLink to="/activity" className={navItem}>
                  <History className="h-4 w-4" aria-hidden="true" />
                  {MORE.activity}
                </NavLink>
              </li>
              <li>
                <NavLink to="/data-quality" className={navItem}>
                  <ListChecks className="h-4 w-4" aria-hidden="true" />
                  {MORE.quality}
                </NavLink>
              </li>
              <li>
                <NavLink to="/backup" className={navItem}>
                  <Database className="h-4 w-4" aria-hidden="true" />
                  {MORE.backup}
                </NavLink>
              </li>
              <li>
                <NavLink to="/users" className={navItem}>
                  <Users className="h-4 w-4" aria-hidden="true" />
                  {MORE.users}
                </NavLink>
              </li>
              <li>
                <NavLink to="/settings" className={navItem}>
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  {MORE.settings}
                </NavLink>
              </li>
              <li>
                <NavLink to="/branding" className={navItem}>
                  <Palette className="h-4 w-4" aria-hidden="true" />
                  المظهر
                </NavLink>
              </li>
            </ul>
          </div>
        ) : null}
      </nav>

      <div className="border-t border-v2-line p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name={user?.full_name ?? user?.username ?? 'مستخدم'} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-v2-ink">
              {user?.full_name ?? user?.username}
            </p>
            <p className="text-[11px] text-v2-ink-3">
              {user?.role === 'admin' ? 'مدير النظام' : 'مستخدم'}
            </p>
          </div>
          <button
            type="button"
            aria-label="تسجيل الخروج"
            onClick={() => void signOut()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-v2-ink-3 transition hover:bg-v2-muted hover:text-v2-ink"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  )
}
