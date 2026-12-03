import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useAuth } from '../lib/auth'

interface ProtectedRouteProps {
  children: ReactNode
  adminOnly?: boolean
  allowPasswordChange?: boolean
}

export default function ProtectedRoute({
  children,
  adminOnly = false,
  allowPasswordChange = false,
}: ProtectedRouteProps) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return <p className="p-8 text-center text-sm text-slate-500">جارٍ التحقق من جلستك...</p>
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }
  if (user.must_change_password && !allowPasswordChange) {
    return <Navigate to="/change-password" replace />
  }
  if (adminOnly && user.role !== 'admin') {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}
