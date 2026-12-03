import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import LoginPage from '../src/pages/LoginPage'
import { ApiError } from '../src/lib/api'
import { useAuth } from '../src/lib/auth'

vi.mock('../src/lib/auth', () => ({ useAuth: vi.fn() }))

const mockedUseAuth = vi.mocked(useAuth)
const login = vi.fn()

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/customers" element={<p>customers-page</p>} />
        <Route path="/change-password" element={<p>change-page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function submit(username: string, password: string) {
  fireEvent.change(screen.getByLabelText('اسم المستخدم'), { target: { value: username } })
  fireEvent.change(screen.getByLabelText('كلمة المرور'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'تسجيل الدخول' }))
}

beforeEach(() => {
  login.mockReset()
  mockedUseAuth.mockReturnValue({
    user: null,
    loading: false,
    login,
    logout: vi.fn(),
    refresh: vi.fn(),
  })
})

describe('LoginPage', () => {
  it('shows a generic message for invalid credentials', async () => {
    login.mockRejectedValue(new ApiError(401, 'invalid_credentials', 'Invalid username or password'))
    renderLogin()
    submit('ali', 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent('اسم المستخدم أو كلمة المرور غير صحيحة')
  })

  it('shows the lockout message', async () => {
    login.mockRejectedValue(
      new ApiError(423, 'account_locked', 'locked', { locked_until: '2026-11-23T19:00:00Z' }),
    )
    renderLogin()
    submit('ali', 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent('تم إيقاف الحساب مؤقتاً')
  })

  it('sends a successful sign-in to the password screen when required', async () => {
    login.mockResolvedValue({
      id: '1',
      username: 'ali',
      full_name: 'Ali',
      role: 'user',
      permissions: [],
      is_active: true,
      must_change_password: true,
      failed_login_count: 0,
      locked_until: null,
      created_at: '',
      updated_at: '',
      created_by: null,
      updated_by: null,
    })
    renderLogin()
    submit('ali', 'secret')
    await waitFor(() => expect(screen.getByText('change-page')).toBeInTheDocument())
  })
})
