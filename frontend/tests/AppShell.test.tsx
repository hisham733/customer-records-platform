import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import AppShell from '../src/components/AppShell'

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      username: 'admin',
      full_name: 'Office Admin',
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
  useCan: () => () => true,
}))

describe('AppShell mobile navigation', () => {
  it('shows the five primary destinations and the admin More sheet', () => {
    render(
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>,
    )

    const navs = screen.getAllByRole('navigation', { name: 'التنقل الرئيسي' })
    const bottom = navs[navs.length - 1]
    for (const label of ['الرئيسية', 'الملاك', 'العملاء', 'جدول العملاء', 'المزيد']) {
      expect(within(bottom).getByText(label)).toBeInTheDocument()
    }

    fireEvent.click(within(bottom).getByText('المزيد'))
    const dialog = screen.getByRole('dialog', { name: 'المزيد' })
    for (const label of [
      'إضافة عميل',
      'مسح مستند',
      'إكسل',
      'جودة البيانات',
      'النشاط',
      'النسخ الاحتياطي',
      'المستخدمون',
      'الإعدادات',
      'المظهر',
      'تغيير كلمة المرور',
      'الحالة',
      'تسجيل الخروج',
    ]) {
      expect(within(dialog).getByText(label)).toBeInTheDocument()
    }
  })
})
