import { expect, test } from '@playwright/test'

const admin = {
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
}

const settings = { app_name: 'سجل العملاء', app_short_name: 'السجل', allowed_extensions: ['.pdf'], max_file_size_mb: 30, max_file_size_bytes: 31457280, version: 1, updated_at: '' }

const summary = { total_customers: 10, duplicate_groups: 1, duplicate_customers: 2, missing_block_customers: 1 }
const members = [
  { id: 'c1', canonical_house_number: '41', raw_house_number: '41', full_name: 'أحمد علي', block: '4', attachment_count: 2, updated_at: '2026-11-26T10:00:00Z' },
  { id: 'c2', canonical_house_number: '41-1', raw_house_number: '41-1', full_name: 'احمد علي', block: '4', attachment_count: 1, updated_at: '2026-11-26T10:00:00Z' },
]

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: admin }) }),
  )
  await page.route('**/api/branding', (route) => route.fulfill({ status: 304 }))
  await page.route('**/api/branding/**', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/settings/public', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings) }),
  )
  await page.route('**/api/data-quality/summary', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(summary) }),
  )
  await page.route('**/api/data-quality/duplicates*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [{ group_key: 'g1', name: 'أحمد علي', block: '4', member_count: 2, members }], page: 1, page_size: 25, total: 1, pages: 1 }),
    }),
  )
  await page.route('**/api/data-quality/missing-block*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [{ id: 'c3', canonical_house_number: '42', raw_house_number: '42', full_name: 'بلا بلوك', block: null, attachment_count: 0, updated_at: '2026-11-26T10:00:00Z' }], page: 1, page_size: 50, total: 1, pages: 1 }),
    }),
  )
})

test('shows the Arabic data quality dashboard and hand-off link', async ({ page }) => {
  await page.goto('/data-quality')
  await expect(page.getByRole('heading', { name: 'جودة البيانات' })).toBeVisible()
  await expect(page.getByText('أحمد علي').first()).toBeVisible()
  await expect(page.getByText(/بلا بلوك/).first()).toBeVisible()
  const handoff = page.getByRole('link', { name: 'اجعله الهدف' }).first()
  await expect(handoff).toHaveAttribute('href', /mergeSource=c2/)
})

test('hands off a duplicate group to the 010 merge dialog', async ({ page }) => {
  const target = { ...members[0], notes: null, extra_fields: {}, created_by: null, created_at: '', updated_at: '' }
  const source = { ...members[1], notes: null, extra_fields: {}, created_by: null, created_at: '', updated_at: '' }
  await page.route('**/api/customers/c1', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(target) }),
  )
  await page.route('**/api/customers/c2', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(source) }),
  )
  await page.route('**/api/customers/c1/attachments', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }),
  )
  await page.route('**/api/customers/c2/attachments', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }),
  )

  await page.goto('/data-quality')
  await page.getByRole('link', { name: 'اجعله الهدف' }).first().click()
  await expect(page).toHaveURL(/\/customers\/c1\?mergeSource=c2$/)
  await expect(
    page.getByRole('dialog', { name: 'دمج عميل في هذا السجل' }),
  ).toBeVisible()
  await expect(page.getByText(/41-1/)).toBeVisible()
})
