import { useState } from 'react'
import { Outlet } from 'react-router-dom'

import BottomNav from './BottomNav'
import MoreSheet from './MoreSheet'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import { SearchSyncProvider } from '../lib/searchSync'

export default function AppShell() {
  const [moreOpen, setMoreOpen] = useState(false)

  return (
    <SearchSyncProvider>
      <div className="min-h-dvh bg-v2-page text-v2-ink">
        <div className="flex min-h-dvh">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <main className="mx-auto w-full max-w-6xl px-4 pb-safe-nav pt-4 sm:px-6 sm:pb-12 sm:pt-6">
              <Outlet />
            </main>
          </div>
        </div>
        <BottomNav onMore={() => setMoreOpen(true)} />
        <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
      </div>
    </SearchSyncProvider>
  )
}
