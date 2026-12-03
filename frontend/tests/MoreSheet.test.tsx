import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import MoreSheet from '../src/components/MoreSheet'

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      username: 'admin',
      full_name: 'مدير المكتب',
      role: 'admin',
      permissions: [],
      is_active: true,
      must_change_password: false,
      failed_login_count: 0,
      locked_until: null,
      created_at: '',
      updated_at: '',
      created_by: null,
      updated_by: null,
    },
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
}))

describe('MoreSheet', () => {
  it('shows the records tabs under More with the Arabic actions', () => {
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <MoreSheet open onClose={onClose} />
      </MemoryRouter>,
    )

    const dialog = screen.getByRole('dialog', { name: 'المزيد' })
    for (const label of ['الملاك', 'جدول العملاء', 'الإعدادات', 'النشاط', 'جودة البيانات', 'النسخ الاحتياطي', 'تغيير كلمة المرور', 'المستخدمون', 'المظهر', 'تسجيل الخروج']) {
      expect(within(dialog).getByText(label)).toBeInTheDocument()
    }

    fireEvent.click(within(dialog).getAllByRole('button', { name: 'إغلاق القائمة' })[0])
    expect(onClose).toHaveBeenCalled()
  })
})
