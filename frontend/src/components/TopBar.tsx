import { Bell, Moon, Sun, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'

import { useAuth } from '../lib/auth'
import { useTheme } from '../lib/theme'
import { Avatar, Button, StatusDot } from '../v2/kit'
import Logo from './ui/Logo'

export default function TopBar() {
  const { user } = useAuth()
  const { resolved, toggle } = useTheme()

  return (
    <header className="sticky top-0 z-30 border-b border-v2-line bg-v2-page/85 backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
        <div className="lg:hidden">
          <Link to="/" aria-label="سجل العملاء — الرئيسية">
            <Logo size="sm" showText />
          </Link>
        </div>

        <div className="ms-auto flex items-center gap-2">
          <StatusDot tone="ok" className="hidden sm:inline-flex">
            متصل
          </StatusDot>

          <Link
            to={user?.role === 'admin' ? '/activity' : '/status'}
            aria-label={user?.role === 'admin' ? 'النشاط' : 'الحالة'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-v2-ink-2 transition hover:bg-v2-muted hover:text-v2-ink"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Button
            variant="ghost"
            size="sm"
            aria-label={resolved === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن'}
            onClick={toggle}
            className="h-9 w-9 px-0"
          >
            {resolved === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>

          <span className="hidden items-center gap-1.5 text-xs text-v2-ink-2 sm:inline-flex">
            <UserRound className="h-4 w-4" aria-hidden="true" />
            {user?.full_name ?? user?.username}
          </span>
          <Avatar name={user?.full_name ?? user?.username ?? 'مستخدم'} size="sm" />
        </div>
      </div>
    </header>
  )
}
