import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { AuditEvent } from '../src/lib/audit'
import type { OwnerHistoryPage } from '../src/lib/customers'
import type { DataQualitySummary } from '../src/lib/dataQuality'
import type { Overview } from '../src/lib/overview'
import { resetDashboardCache } from '../src/lib/dashboard'
import HomePage from '../src/pages/HomePage'
import { fetchOverview } from '../src/lib/overview'
import { listOwnerHistory } from '../src/lib/customers'
import { getDataQualitySummary } from '../src/lib/dataQuality'

const authState = vi.hoisted(() => ({
  user: {
    id: 'u1',
    username: 'admin',
    full_name: 'مدير المكتب',
    role: 'admin' as 'admin' | 'user',
    permissions: [] as string[],
    is_active: true,
    must_change_password: false,
    failed_login_count: 0,
    locked_until: null,
    created_at: '',
    updated_at: '',
    created_by: null,
    updated_by: null,
  },
}))

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({
    user: authState.user,
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  }),
  useCan: () => (permission: string) =>
    authState.user.role === 'admin' || authState.user.permissions.includes(permission),
}))

vi.mock('../src/lib/overview', () => ({ fetchOverview: vi.fn() }))
vi.mock('../src/lib/customers', () => ({
  listOwnerHistory: vi.fn(),
  createCustomer: vi.fn(),
}))
vi.mock('../src/lib/dataQuality', () => ({ getDataQualitySummary: vi.fn() }))

const activity: AuditEvent[] = [
  {
    id: 'e1',
    occurred_at: '2026-12-03T09:50:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'settings.updated',
    entity: { type: 'settings', id: '1' },
    metadata: { changed_fields: ['max_file_size_mb'] },
    source: { ip: '127.0.0.1', user_agent: 'playwright-agent' },
  },
  {
    id: 'e2',
    occurred_at: '2026-12-03T09:40:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'customer.owner_changed',
    entity: { type: 'customer', id: 'c1' },
    metadata: {
      house_number: '43-6',
      previous_owner: 'أحمد علي',
      new_owner: 'سالم',
    },
    source: { ip: '127.0.0.1', user_agent: 'playwright-agent' },
  },
  {
    id: 'e3',
    occurred_at: '2026-12-03T09:30:00Z',
    actor: { user_id: 'u2', username: 'sara', full_name: 'سارة' },
    action: 'branding.updated',
    entity: { type: 'branding', id: '1' },
    metadata: { changed_fields: ['accent_color'] },
    source: { ip: '127.0.0.1', user_agent: 'playwright-agent' },
  },
  {
    id: 'e4',
    occurred_at: '2026-12-03T09:20:00Z',
    actor: { user_id: 'u3', username: 'omar', full_name: 'عمر' },
    action: 'user.created',
    entity: { type: 'user', id: 'u4' },
    metadata: { username: 'new-user' },
    source: { ip: '127.0.0.1', user_agent: 'playwright-agent' },
  },
  {
    id: 'e5',
    occurred_at: '2026-12-03T09:10:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'user.updated',
    entity: { type: 'user', id: 'u4' },
    metadata: { username: 'new-user', changed_fields: ['role'] },
    source: { ip: '127.0.0.1', user_agent: 'playwright-agent' },
  },
  {
    id: 'e6',
    occurred_at: '2026-12-03T09:00:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'auth.login_succeeded',
    entity: null,
    metadata: {},
    source: { ip: '127.0.0.1', user_agent: 'playwright-agent' },
  },
]

const overview: Overview = {
  customers_total: 42,
  documents_total: 7,
  storage_bytes: 1024,
  uploads_this_week: 3,
  recent_customers: [],
  activity,
  data_quality: null,
  backup: null,
  last_import: null,
}

const ownerHistory: OwnerHistoryPage = {
  items: [
    {
      id: 'h1',
      customer_id: 'c1',
      house_number: '43-6',
      raw_house_number: '43-6',
      block: 'البلوك 4',
      owner_name: 'سالم',
      previous_name: 'أحمد علي',
      action: 'changed',
      changed_at: '2026-12-03T09:40:00Z',
      changed_by_name: 'مدير المكتب',
      current_owner: 'سالم',
    },
    {
      id: 'h2',
      customer_id: 'c2',
      house_number: '44-1',
      raw_house_number: '44-1',
      block: 'البلوك 4',
      owner_name: 'عمر',
      previous_name: 'خالد',
      action: 'changed',
      changed_at: '2026-12-02T09:40:00Z',
      changed_by_name: 'مدير المكتب',
      current_owner: 'عمر',
    },
    {
      id: 'h3',
      customer_id: 'c3',
      house_number: '45-2',
      raw_house_number: '45-2',
      block: 'البلوك 5',
      owner_name: 'علي',
      previous_name: 'يوسف',
      action: 'restored',
      changed_at: '2026-12-01T09:40:00Z',
      changed_by_name: 'مدير المكتب',
      current_owner: 'علي',
    },
  ],
  page: 1,
  page_size: 3,
  total: 10,
  pages: 4,
}

const dataQuality: DataQualitySummary = {
  total_customers: 42,
  duplicate_groups: 2,
  duplicate_customers: 5,
  missing_block_customers: 3,
  invalid_house_customers: 1,
  unknown_name_customers: 4,
}

beforeEach(() => {
  vi.clearAllMocks()
  resetDashboardCache()
  authState.user = {
    id: 'u1',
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
  }
  vi.mocked(fetchOverview).mockResolvedValue({
    ...overview,
    data_quality: dataQuality,
  })
  vi.mocked(listOwnerHistory).mockResolvedValue(ownerHistory)
})

function renderHome() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
}

describe('HomePage dashboard', () => {
  it('renders the fixed sections with live API values for an administrator', async () => {
    renderHome()

    expect(await screen.findByText('مهام سريعة')).toBeInTheDocument()
    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getByText('جودة البيانات')).toBeInTheDocument()
    expect(screen.getByText('تغييرات الملكية')).toBeInTheDocument()
    expect(screen.getByText('آخر النشاط')).toBeInTheDocument()

    for (const label of ['تعديل الإعدادات', 'تغيير مالك', 'تعديل المظهر', 'إضافة مستخدم', 'تعديل مستخدم']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.queryByText('تسجيل دخول ناجح')).toBeNull()
    expect(screen.getByText(/سارة/)).toBeInTheDocument()
    expect(getDataQualitySummary).not.toHaveBeenCalled()
  })

  it('opens activity details without exposing IP or user agent', async () => {
    renderHome()
    await screen.findByText('تعديل الإعدادات')

    fireEvent.click(screen.getByText('تعديل الإعدادات'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('تفاصيل النشاط')).toBeInTheDocument()
    expect(within(dialog).getByText('مدير المكتب')).toBeInTheDocument()
    expect(screen.queryByText(/127\.0\.0\.1/)).toBeNull()
    expect(screen.queryByText(/playwright-agent/)).toBeNull()
  })

  it('shows ownership details and the customer record action', async () => {
    renderHome()
    await screen.findByText('تغيير مالك')

    fireEvent.click(screen.getByText('تغيير مالك'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('المالك السابق')).toBeInTheDocument()
    expect(within(dialog).getByText('أحمد علي')).toBeInTheDocument()
    expect(within(dialog).getByText('المالك الجديد')).toBeInTheDocument()
    expect(within(dialog).getByText('سالم')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'عرض سجل العميل' })).toBeInTheDocument()
  })

  it('opens the existing customer form inside a modal', async () => {
    renderHome()
    await screen.findByText('مهام سريعة')

    fireEvent.click(screen.getByRole('button', { name: /إضافة عميل/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'إضافة عميل' })).toBeInTheDocument()
    for (const label of ['المالك', 'البلوك', 'رقم المنزل', 'الهاتف', 'الموقع']) {
      expect(within(dialog).getByLabelText(label)).toBeInTheDocument()
    }
  })

  it('hides Data Quality and Recent Activity from non-admins with customers.view', async () => {
    authState.user = {
      ...authState.user,
      role: 'user',
      permissions: ['customers.view'],
    }
    renderHome()

    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(screen.getByText('تغييرات الملكية')).toBeInTheDocument()
    expect(screen.getByText('عرض كل العملاء')).toBeInTheDocument()
    expect(screen.queryByText('جودة البيانات')).toBeNull()
    expect(screen.queryByText('آخر النشاط')).toBeNull()
    expect(screen.queryByRole('button', { name: /إضافة عميل/ })).toBeNull()
    expect(getDataQualitySummary).not.toHaveBeenCalled()
  })
})
