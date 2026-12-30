import { expect, test } from '@playwright/test'

const admin = {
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

const staff = { ...admin, id: 'u2', username: 'staff', full_name: 'موظف', role: 'user', permissions: ['customers.view'] }

const settings = {
  app_name: 'سجل العملاء',
  app_short_name: 'السجل',
  allowed_extensions: ['.pdf'],
  max_file_size_mb: 30,
  max_file_size_bytes: 31457280,
  version: 1,
  updated_at: '',
}

const activity = [
  {
    id: 'e1',
    occurred_at: '2026-12-03T09:50:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'settings.updated',
    entity: { type: 'settings', id: '1' },
    metadata: { changed_fields: ['max_file_size_mb'] },
    source: { ip: '127.0.0.1', user_agent: 'playwright' },
  },
  {
    id: 'e2',
    occurred_at: '2026-12-03T09:40:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'customer.owner_changed',
    entity: { type: 'customer', id: 'c1' },
    metadata: { house_number: '43-6', previous_owner: 'أحمد علي', new_owner: 'سالم' },
    source: { ip: '127.0.0.1', user_agent: 'playwright' },
  },
  {
    id: 'e3',
    occurred_at: '2026-12-03T09:30:00Z',
    actor: { user_id: 'u2', username: 'sara', full_name: 'سارة' },
    action: 'branding.updated',
    entity: { type: 'branding', id: '1' },
    metadata: { changed_fields: ['accent_color'] },
    source: { ip: '127.0.0.1', user_agent: 'playwright' },
  },
  {
    id: 'e4',
    occurred_at: '2026-12-03T09:20:00Z',
    actor: { user_id: 'u3', username: 'omar', full_name: 'عمر' },
    action: 'user.created',
    entity: { type: 'user', id: 'u4' },
    metadata: { username: 'new-user' },
    source: { ip: '127.0.0.1', user_agent: 'playwright' },
  },
  {
    id: 'e5',
    occurred_at: '2026-12-03T09:10:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'user.updated',
    entity: { type: 'user', id: 'u4' },
    metadata: { username: 'new-user', changed_fields: ['role'] },
    source: { ip: '127.0.0.1', user_agent: 'playwright' },
  },
  {
    id: 'e6',
    occurred_at: '2026-12-03T09:00:00Z',
    actor: { user_id: 'u1', username: 'admin', full_name: 'مدير المكتب' },
    action: 'auth.login_succeeded',
    entity: null,
    metadata: {},
    source: { ip: '127.0.0.1', user_agent: 'playwright' },
  },
]

const overview = {
  customers_total: 1234,
  documents_total: 12,
  storage_bytes: 1024,
  uploads_this_week: 4,
  trends: {
    customers: [1, 2, 3],
    documents: [1, 2, 3],
    storage: [1, 2, 3],
    uploads: [1, 2, 3],
  },
  recent_customers: [],
  activity,
  data_quality: null,
  backup: null,
  last_import: null,
}

const ownerHistory = {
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

const quality = {
  total_customers: 1234,
  duplicate_groups: 2,
  duplicate_customers: 5,
  missing_block_customers: 3,
  invalid_house_customers: 1,
}

const customer = {
  id: 'c1',
  canonical_house_number: '43-6',
  raw_house_number: '43-6',
  house_number_sort_key: 'A000000000043-000006|43-6',
  full_name: 'أحمد علي',
  block: 'البلوك 4',
  phone: null,
  location: null,
  notes: null,
  extra_fields: {},
  created_by: null,
  created_at: '2026-11-23T00:00:00Z',
  updated_at: '2026-11-23T00:00:00Z',
}

const customers = { items: [customer], page: 1, page_size: 50, total: 1, pages: 1 }

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: admin }) }),
  )
  await page.route('**/api/branding', (route) => route.fulfill({ status: 304 }))
  await page.route('**/api/branding/**', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/settings/public', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings) }),
  )
  await page.route('**/api/overview', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(overview) }),
  )
  await page.route('**/api/data-quality/summary', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(quality) }),
  )
  await page.route('**/api/customers*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(customers) }),
  )
  await page.route('**/api/customers/owner-history*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ownerHistory) }),
  )
  await page.route('**/api/customers/owners*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], page: 1, page_size: 50, total: 0, pages: 0 }) }),
  )
  await page.route('**/api/customers/table*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...customers, extra_keys: [], page: 1, page_size: 500, pages: 1 }),
    }),
  )
  await page.route('**/api/customers/blocks', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ blocks: ['البلوك 4'] }) }),
  )
})

test('renders the fixed dashboard sections with live values', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('heading', { name: 'لوحة التحكم' })).toBeVisible()
  await expect(page.getByText('مهام سريعة')).toBeVisible()
  await expect(page.getByText('مهام المتابعة')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'آخر النشاط' })).toBeVisible()
  await expect(page.getByText('1,234')).toBeVisible()
  const monitoring = page.locator('section[aria-labelledby="monitoring-heading"]')
  await expect(monitoring.getByText('جودة البيانات')).toBeVisible()
  await expect(monitoring.getByText('تغييرات الملكية')).toBeVisible()
  await expect(page.getByText('تعديل الإعدادات')).toBeVisible()

  const items = page.locator('section[aria-labelledby="activity-heading"] .divide-y > button')
  await expect(items).toHaveCount(5)
  await expect(page.getByText('تسجيل دخول ناجح')).toHaveCount(0)
})

test('opens the Add Customer modal with the existing form', async ({ page }) => {
  await page.goto('/')

  await page.getByRole('button', { name: /إضافة عميل/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'إضافة عميل' })).toBeVisible()
  for (const label of ['المالك', 'البلوك', 'رقم المنزل', 'الهاتف', 'الموقع', 'ملاحظات']) {
    await expect(dialog.getByLabel(label)).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('shows the five-item mobile navigation and opens Customer Table', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-mobile', 'the five-tab bar is the phone navigation')
  await page.goto('/')

  const nav = page.getByRole('navigation', { name: 'التنقل الرئيسي' }).last()
  for (const label of ['الرئيسية', 'الملاك', 'العملاء', 'جدول العملاء', 'المزيد']) {
    await expect(nav.getByText(label, { exact: true })).toBeVisible()
  }
  await nav.getByText('جدول العملاء', { exact: true }).click()
  await expect(page).toHaveURL(/\/table$/)
  await expect(page.getByRole('heading', { name: 'جدول العملاء' })).toBeVisible()
})

test('uses a native block picker on the phone', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-mobile', 'the native picker is the phone fallback')
  await page.route('**/api/customers/blocks', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ blocks: ['1', '2', 'A'] }),
    }),
  )
  await page.goto('/customers')

  const select = page.locator('select[aria-label="تصفية بالبلوك"]')
  await expect(select).toBeVisible()
  await expect(select.locator('option')).toHaveCount(4)
  const request = page.waitForRequest(
    (item) => item.url().includes('/api/customers?') && item.url().includes('block=A'),
  )
  await select.selectOption('A')
  await request
  await expect(select).toHaveValue('A')
})

test('hides Data Quality and activity from staff with customers.view', async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: staff }) }),
  )
  await page.goto('/')

  await expect(page.getByText('1,234')).toBeVisible()
  await expect(page.getByText('تغييرات الملكية')).toBeVisible()
  await expect(page.getByText('عرض كل العملاء')).toBeVisible()
  await expect(page.getByText('جودة البيانات')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'آخر النشاط' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /إضافة عميل/ })).toHaveCount(0)
})

test('opens activity details and links to the customer record', async ({ page }) => {
  await page.goto('/')

  await page.getByText('تغيير مالك').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('تفاصيل النشاط')).toBeVisible()
  await expect(dialog.getByText('المالك السابق')).toBeVisible()
  await expect(dialog.getByText('أحمد علي')).toBeVisible()
  await expect(dialog.getByText('المالك الجديد')).toBeVisible()
  await expect(dialog.getByText('سالم')).toBeVisible()
  await expect(page.getByText(/127\.0\.0\.1/)).toHaveCount(0)
  await expect(page.getByText('playwright')).toHaveCount(0)
})
