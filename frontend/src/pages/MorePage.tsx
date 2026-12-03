import { Database, History, KeyRound, ListChecks, LogOut, Palette, Settings, Table2, UserCog, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'

import { useAuth } from '../lib/auth'
import { MORE } from '../lib/strings'
import Card from '../components/ui/Card'

const itemClass =
  'flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-sm font-medium text-v2-ink transition hover:bg-v2-muted dark:text-v2-ink dark:hover:bg-v2-muted'

export default function MorePage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function signOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-serif text-2xl font-bold text-v2-ink">
          {MORE.title}
        </h1>
        <p className="text-sm text-v2-ink-2">
          {user?.full_name} ({user?.username})
        </p>
      </header>

      <Card className="space-y-1 p-2">
        <Link to="/owners" className={itemClass}>
          <UserCog className="h-5 w-5" />
          {MORE.owners}
        </Link>
        <Link to="/table" className={itemClass}>
          <Table2 className="h-5 w-5" />
          {MORE.table}
        </Link>
        <Link to="/change-password" className={itemClass}>
          <KeyRound className="h-5 w-5" />
          {MORE.account}
        </Link>
        {user?.role === 'admin' ? (
          <>
            <Link to="/data-quality" className={itemClass}>
              <ListChecks className="h-5 w-5" />
              {MORE.quality}
            </Link>
            <Link to="/backup" className={itemClass}>
              <Database className="h-5 w-5" />
              {MORE.backup}
            </Link>
            <Link to="/settings" className={itemClass}>
              <Settings className="h-5 w-5" />
              {MORE.settings}
            </Link>
            <Link to="/activity" className={itemClass}>
              <History className="h-5 w-5" />
              {MORE.activity}
            </Link>
            <Link to="/users" className={itemClass}>
              <Users className="h-5 w-5" />
              {MORE.users}
            </Link>
            <Link to="/branding" className={itemClass}>
              <Palette className="h-5 w-5" />
              المظهر
            </Link>
          </>
        ) : null}
        <button type="button" onClick={() => void signOut()} className={`${itemClass} w-full`}>
          <LogOut className="h-5 w-5" />
          {MORE.logout}
        </button>
      </Card>

    </div>
  )
}
