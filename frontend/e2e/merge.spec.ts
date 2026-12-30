import { expect, test } from '@playwright/test'

import { CUSTOMER_MERGING_ENABLED } from '../src/lib/features'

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

const target = {
  id: 'c1',
  canonical_house_number: '41',
  raw_house_number: '41',
  house_number_sort_key: '41',
  full_name: 'الهدف',
  block: 'A',
  notes: 'هدف',
  extra_fields: {},
  created_by: null,
  created_at: '',
  updated_at: '',
}

const source = {
  ...target,
  id: 'c2',
  canonical_house_number: '41-1',
  raw_house_number: '41-1',
  full_name: 'المصدر',
  notes: 'مصدر',
}

const attachments = [
  {
    id: 'a1',
    customer_id: 'c1',
    label: 'الأول',
    original_filename: 'first.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 100,
    source_type: 'upload',
    public_token: 't1',
    public_url: '/f/t1',
    uploaded_by: null,
    uploaded_by_name: null,
    created_at: '2026-11-26T10:00:00Z',
  },
  {
    id: 'a2',
    customer_id: 'c1',
    label: 'الثاني',
    original_filename: 'second.pdf',
    mime_type: 'application/pdf',
    file_size_bytes: 100,
    source_type: 'upload',
    public_token: 't2',
    public_url: '/f/t2',
    uploaded_by: null,
    uploaded_by_name: null,
    created_at: '2026-11-26T10:00:00Z',
  },
]

const settings = { app_name: 'سجل العملاء', app_short_name: 'السجل', allowed_extensions: ['.pdf'], max_file_size_mb: 30, max_file_size_bytes: 31457280, version: 1, updated_at: '' }

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: admin }) }),
  )
  await page.route('**/api/branding', (route) => route.fulfill({ status: 304 }))
  await page.route('**/api/branding/**', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/settings/public', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings), headers: { ETag: '"1"' } }),
  )
  await page.route('**/api/customers/c1', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(target) }),
  )
  await page.route('**/api/customers/c1/attachments', (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: attachments }) })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ stored_count: 0, rejected_count: 0, results: [] }) })
  })
})

test('administrator merges a source customer into the target', async ({ page }) => {
  test.skip(!CUSTOMER_MERGING_ENABLED, 'customer merging is disabled')
  await page.route('**/api/customers?*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [source], page: 1, page_size: 10, total: 1, pages: 1 }) }),
  )
  await page.route('**/api/customers/c2/attachments', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [] }) }),
  )
  await page.route('**/api/customers/c1/merge', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ target, source_house_number: '41-1', moved_attachments: 0, changed_fields: [], merged_at: '' }) }),
  )

  await page.goto('/customers/c1')
  await expect(page.getByRole('heading', { name: 'الهدف' })).toBeVisible()
  await page.getByRole('button', { name: 'دمج عميل' }).click()
  await page.getByRole('button', { name: 'بحث' }).click()
  await page.getByText(/41-1/).click()
  await page.getByLabel('اكتب رقم سكن المصدر للتأكيد').fill('41-1')
  await page.getByRole('button', { name: 'دمج العميل' }).click()
  await expect(page.getByRole('heading', { name: 'الهدف' })).toBeVisible()
})

test('permitted user merges two attachments into a new PDF', async ({ page }) => {
  let merged: Record<string, unknown> | null = null
  await page.route('**/api/customers/c1/attachments/merge', (route) => {
    merged = route.request().postDataJSON() as Record<string, unknown>
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        attachment: { ...attachments[0], id: 'a3', label: 'مستند مدمج', source_type: 'merge', public_token: 't3', public_url: '/f/t3' },
        pages: 2,
        source_ids: ['a1', 'a2'],
      }),
    })
  })

  await page.goto('/customers/c1')
  await expect(page.getByRole('heading', { name: 'الهدف' })).toBeVisible()
  await page.getByRole('button', { name: 'المستندات' }).click()
  await expect(page.getByText('الأول')).toBeVisible()
  await page.getByRole('button', { name: 'دمج مستندات' }).click()
  await page.getByLabel('اختيار first.pdf').check()
  await page.getByLabel('اختيار second.pdf').check()
  await page.getByRole('button', { name: /دمج 2 مستندات في PDF/ }).click()
  await page.getByRole('button', { name: 'دمج وحذف الأصل' }).click()
  await expect(page.getByText(/وحُذفت المستندات الأصلية/)).toBeVisible()
  expect(merged?.attachment_ids).toEqual(['a1', 'a2'])
})
