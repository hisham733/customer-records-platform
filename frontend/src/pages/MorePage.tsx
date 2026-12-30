import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import MoreLinks from '../components/MoreLinks'
import Card from '../components/ui/Card'
import { useAuth } from '../lib/auth'
import { MORE } from '../lib/strings'

const logoutClass =
  'flex min-h-[46px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-v2-ink-2 transition duration-150 hover:bg-v2-muted hover:text-v2-ink'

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
        <h1 className="font-serif text-2xl font-bold text-v2-ink">{MORE.title}</h1>
        <p className="text-sm text-v2-ink-2">
          {user?.full_name} ({user?.username})
        </p>
      </header>

      <Card className="p-2">
        <MoreLinks />
        <div className="mt-3 border-t border-v2-line pt-2">
          <button type="button" onClick={() => void signOut()} className={logoutClass}>
            <LogOut className="h-5 w-5" aria-hidden="true" />
            {MORE.logout}
          </button>
        </div>
      </Card>
    </div>
  )
}
