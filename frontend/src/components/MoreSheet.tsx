import { LogOut, X } from 'lucide-react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

import { useAuth } from '../lib/auth'
import { MORE } from '../lib/strings'
import MoreLinks from './MoreLinks'
import Logo from './ui/Logo'

const logoutClass =
  'flex min-h-[46px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-v2-ink-2 transition duration-150 hover:bg-v2-muted hover:text-v2-ink'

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

  return (
    <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label={MORE.title}>
      <button
        type="button"
        aria-label="إغلاق القائمة"
        className="absolute inset-0 bg-v2-navy/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="safe-bottom absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-2xl border border-v2-line bg-v2-card p-5 shadow-v2-lg">
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-v2-muted" />
        <div className="sticky top-0 flex items-center justify-between bg-v2-card pb-2">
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
        <p className="text-xs text-v2-ink-3">
          {user?.full_name} ({user?.username})
        </p>

        <div className="mt-1">
          <MoreLinks onNavigate={onClose} />
          <div className="mt-3 border-t border-v2-line pt-2">
            <button type="button" onClick={() => void signOut()} className={logoutClass}>
              <LogOut className="h-5 w-5" aria-hidden="true" />
              {MORE.logout}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
