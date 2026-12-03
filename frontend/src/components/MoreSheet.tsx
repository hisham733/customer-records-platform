import { Database, History, KeyRound, ListChecks, LogOut, Palette, Settings, Table2, UserCog, Users, X } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { useAuth } from '../lib/auth'
import { MORE } from '../lib/strings'
import Logo from './ui/Logo'

export default function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) {
      return
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) {
    return null
  }

  async function signOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  const itemClass =
    'flex min-h-[48px] items-center gap-3 rounded-lg px-3 text-sm font-medium text-v2-ink-2 transition duration-150 hover:bg-v2-muted hover:text-v2-ink'
  const sectionLabel = 'px-3 pb-1 pt-3 text-[10px] font-semibold text-v2-ink-3'

  return (
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={MORE.title}>
      <button
        type="button"
        aria-label="إغلاق القائمة"
        className="absolute inset-0 bg-v2-navy/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="safe-bottom absolute inset-x-0 bottom-0 rounded-t-2xl border border-v2-line bg-v2-card p-5 shadow-v2-lg">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-v2-muted" />
        <div className="flex items-center justify-between">
          <Logo size="sm" showText />
          <button
            type="button"
            aria-label="إغلاق القائمة"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-v2-ink-2 transition hover:bg-v2-muted hover:text-v2-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-3 text-xs text-v2-ink-3">
          {user?.full_name} ({user?.username})
        </p>

        <div className="mt-1 space-y-0.5">
          <p className={sectionLabel}>السجلات</p>
          <Link to="/owners" onClick={onClose} className={itemClass}>
            <UserCog className="h-5 w-5" aria-hidden="true" />
            {MORE.owners}
          </Link>
          <Link to="/table" onClick={onClose} className={itemClass}>
            <Table2 className="h-5 w-5" aria-hidden="true" />
            {MORE.table}
          </Link>

          <p className={sectionLabel}>الحساب</p>
          <Link to="/change-password" onClick={onClose} className={itemClass}>
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            تغيير كلمة المرور
          </Link>

          {user?.role === 'admin' ? (
            <>
              <p className={sectionLabel}>الإدارة</p>
              <Link to="/data-quality" onClick={onClose} className={itemClass}>
                <ListChecks className="h-5 w-5" aria-hidden="true" />
                {MORE.quality}
              </Link>
              <Link to="/backup" onClick={onClose} className={itemClass}>
                <Database className="h-5 w-5" aria-hidden="true" />
                {MORE.backup}
              </Link>
              <Link to="/settings" onClick={onClose} className={itemClass}>
                <Settings className="h-5 w-5" aria-hidden="true" />
                {MORE.settings}
              </Link>
              <Link to="/activity" onClick={onClose} className={itemClass}>
                <History className="h-5 w-5" aria-hidden="true" />
                {MORE.activity}
              </Link>
              <Link to="/users" onClick={onClose} className={itemClass}>
                <Users className="h-5 w-5" aria-hidden="true" />
                {MORE.users}
              </Link>
              <Link to="/branding" onClick={onClose} className={itemClass}>
                <Palette className="h-5 w-5" aria-hidden="true" />
                المظهر
              </Link>
            </>
          ) : null}

          <button type="button" onClick={() => void signOut()} className={`${itemClass} w-full`}>
            <LogOut className="h-5 w-5" aria-hidden="true" />
            {MORE.logout}
          </button>
        </div>

      </div>
    </div>
  )
}
