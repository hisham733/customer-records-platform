import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ProtectedRoute from '../src/components/ProtectedRoute'
import { useAuth } from '../src/lib/auth'

vi.mock('../src/lib/auth', () => ({ useAuth: vi.fn() }))

const mockedUseAuth = vi.mocked(useAuth)

function renderAt(path: string, element: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>login-page</p>} />
        <Route path="/change-password" element={<p>change-page</p>} />
        <Route path="/" element={<p>home-page</p>} />
        <Route path="/users" element={element} />
      </Routes>
    </MemoryRouter>,
  )
}

const baseUser = {
  id: '1',
  username: 'ali',
  full_name: 'Ali',
  role: 'user' as const,
  permissions: [],
  is_active: true,
  must_change_password: false,
  failed_login_count: 0,
  locked_until: null,
  created_at: '',
  updated_at: '',
  created_by: null,
  updated_by: null,
}

beforeEach(() => {
  mockedUseAuth.mockReset()
})

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to login', () => {
    mockedUseAuth.mockReturnValue({
      user: null,
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn(),
    })
    renderAt('/users', <ProtectedRoute>secret</ProtectedRoute>)
    expect(screen.getByText('login-page')).toBeInTheDocument()
  })

  it('sends a forced-change user to the password screen', () => {
    mockedUseAuth.mockReturnValue({
      user: { ...baseUser, must_change_password: true },
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn(),
    })
    renderAt('/users', <ProtectedRoute>secret</ProtectedRoute>)
    expect(screen.getByText('change-page')).toBeInTheDocument()
  })

  it('blocks a standard user from an admin-only route', () => {
    mockedUseAuth.mockReturnValue({
      user: baseUser,
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn(),
    })
    renderAt('/users', <ProtectedRoute adminOnly>secret</ProtectedRoute>)
    expect(screen.getByText('home-page')).toBeInTheDocument()
  })
})
