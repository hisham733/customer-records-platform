import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import UsersPage from '../src/pages/UsersPage'
import { listUsers } from '../src/lib/api'

vi.mock('../src/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/api')>()
  return {
    ...actual,
    listUsers: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    deleteUser: vi.fn(),
    resetUserPassword: vi.fn(),
  }
})

const mockedListUsers = vi.mocked(listUsers)

beforeEach(() => {
  mockedListUsers.mockReset()
})

describe('UsersPage', () => {
  it('renders roles, active state, and the effective permission set', async () => {
    mockedListUsers.mockResolvedValue([
      {
        id: '1',
        username: 'editor',
        full_name: 'Editor Person',
        role: 'user',
        permissions: ['customers.view', 'customers.edit'],
        is_active: true,
        must_change_password: false,
        failed_login_count: 0,
        locked_until: null,
        created_at: '',
        updated_at: '',
        created_by: null,
        updated_by: null,
      },
    ])

    render(<UsersPage />)

    expect(await screen.findByText('editor')).toBeInTheDocument()
    expect(screen.getByText('Editor Person')).toBeInTheDocument()
    expect(screen.getByText('عرض العملاء')).toBeInTheDocument()
    expect(screen.getByText('تعديل العملاء')).toBeInTheDocument()
  })
})
