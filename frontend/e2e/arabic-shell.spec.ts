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


const settings = {
  app_name: 'سجل العملاء',
  app_short_name: 'السجل',
  allowed_extensions: ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.doc', '.docx', '.xls', '.xlsx'],
  max_file_size_mb: 30,
  max_file_size_bytes: 31457280,
  version: 1,
  updated_at: '2026-11-26T10:00:00Z',
  updated_by: null,
  updated_by_name: null,
}


const backupSettings = {
  enabled: true,
  schedule_time: '02:00',
  retention_sets: 30,
  version: 1,
  updated_at: '2026-11-26T10:00:00Z',
  updated_by: null,
  updated_by_name: null,
}

const backupStatus = {
  state: 'ok',
  enabled: true,
  schedule_time: '02:00',
  retention_sets: 30,
  backup_root: '/data/backups',
  read_only: true,
  next_due_at: '2026-11-27T02:00:00+08:00',
  last_success: {
    set_name: '2026-11-26_020000',
    finished_at: '2026-11-26T02:04:12Z',
    age_hours: 8.2,
    app_version: '0.2.0',
    db_revision: '0009',
    customers: 8000,
    attachments: 12000,
    legacy_files: 40,
    duration_seconds: 252,
    verified: true,
  },
  last_attempt: {
    set_name: '2026-11-26_020000',
    status: 'success',
    finished_at: '2026-11-26T02:04:12Z',
    error: null,
    checks: { database_dump_ok: true, attachments_ok: true, legacy_import_ok: true, manifest_ok: true },
  },
  scheduler: {
    checked_at: '2026-11-26T10:00:00Z',
    age_minutes: 2,
    state: 'idle',
    next_due_at: '2026-11-27T02:00:00+08:00',
    reason: 'not_due',
    error: null,
    policy_version: 1,
    stale: false,
  },
  warnings: [],
}

const auditEvent = {
  id: 'e1',
  occurred_at: '2026-11-26T10:00:00Z',
  actor: { user_id: '1', username: 'admin', full_name: 'مدير المكتب' },
  action: 'settings.updated',
  entity: { type: 'settings', id: '1' },
  metadata: { changed_fields: ['max_file_size_mb'], max_file_size_mb: 5 },
  source: { ip: '127.0.0.1', user_agent: 'playwright' },
}

const customers = {
  items: [
    {
      id: 'c1',
      canonical_house_number: '43-6',
      raw_house_number: '43 -- 6',
      house_number_sort_key: 'A000000000043-000006|43-6',
      full_name: 'أحمد علي',
      block: 'البلوك 4',
      notes: null,
      extra_fields: {},
      created_by: null,
      created_at: '2026-11-23T00:00:00Z',
      updated_at: '2026-11-23T00:00:00Z',
    },
  ],
  page: 1,
  page_size: 50,
  total: 1,
  pages: 1,
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: admin }) }),
  )
  await page.route('**/api/branding', (route) => route.fulfill({ status: 304 }))
  await page.route('**/api/branding/**', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/backup/settings', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(backupSettings) }),
  )
  await page.route('**/api/backup/status*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(backupStatus) }),
  )
  await page.route('**/api/settings/public', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(settings),
      headers: { ETag: '"1"' },
    }),
  )
  await page.route('**/api/customers*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(customers) }),
  )
})

test('loads the Arabic RTL shell and searches live', async ({ page }) => {
  await page.goto('/customers')

  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.getByRole('heading', { name: 'العملاء' })).toBeVisible()
  await expect(page.getByText('أحمد علي')).toBeVisible()
  await expect(page.getByText(/البلوك 4/)).toBeVisible()

  const searchRequest = page.waitForRequest(
    (request) => request.url().includes('/api/customers') && request.url().includes('q='),
  )
  await page.getByLabel('بحث').fill('أحمد')
  await searchRequest
})

test('shows the five Arabic destinations and opens Add from More', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-mobile', 'the five-tab bar is the phone navigation')
  await page.goto('/customers')

  const nav = page.getByRole('navigation', { name: 'التنقل الرئيسي' }).last()
  for (const label of ['الرئيسية', 'الملاك', 'العملاء', 'جدول العملاء', 'المزيد']) {
    await expect(nav.getByText(label, { exact: true })).toBeVisible()
  }

  await nav.getByText('المزيد', { exact: true }).click()
  await page.getByRole('dialog', { name: 'المزيد' }).getByText('إضافة عميل', { exact: true }).click()
  await expect(page).toHaveURL(/\/customers\/new$/)
  await expect(page.getByRole('heading', { name: 'عميل جديد' })).toBeVisible()
})

test('signs in through the Arabic form', async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'not_authenticated', detail: 'login required' }),
    }),
  )
  await page.route('**/api/auth/login', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: admin }) }),
  )

  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible()
  await page.getByLabel('اسم المستخدم').fill('admin')
  await page.getByLabel('كلمة المرور', { exact: true }).fill('secret-pass-123')
  await page.getByRole('button', { name: 'تسجيل الدخول' }).click()

  await expect(page).toHaveURL(/\/customers$/)
  await expect(page.getByRole('heading', { name: 'العملاء' })).toBeVisible()
})

test('creates a customer with the four Arabic fields', async ({ page }) => {
  await page.route('**/api/customers', (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify(customers.items[0]),
      })
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(customers),
    })
  })
  await page.route('**/api/customers/c1', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(customers.items[0]),
    }),
  )
  await page.route('**/api/customers/c1/attachments', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], page: 1, page_size: 50, total: 0, pages: 0 }),
    }),
  )

  await page.goto('/customers/new')
  await page.getByLabel('الاسم').fill('أحمد علي')
  await page.getByLabel('البلوك').fill('البلوك 4')
  await page.getByLabel('رقم المنزل').fill('43 -- 6')
  await page.getByLabel('ملاحظات').fill('ملاحظة')
  await page.getByRole('button', { name: 'حفظ العميل' }).click()

  await expect(page).toHaveURL(/\/customers\/c1$/)
  await expect(page.getByRole('heading', { name: 'أحمد علي' })).toBeVisible()
  await expect(page.getByText('البلوك: البلوك 4')).toBeVisible()
})

test('rejects a duplicate house number in Arabic', async ({ page }) => {
  await page.route('**/api/customers', (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'duplicate_house_number',
          detail: 'duplicate',
          context: { existing_customer_name: 'أحمد علي' },
        }),
      })
    }
    return route.continue()
  })

  await page.goto('/customers/new')
  await page.getByLabel('الاسم').fill('أحمد علي')
  await page.getByLabel('رقم المنزل').fill('43 -- 6')
  await page.getByRole('button', { name: 'حفظ العميل' }).click()

  await expect(page.getByRole('alert')).toHaveText('رقم المنزل مسجل مسبقاً باسم أحمد علي.')
})

test('opens Status from More', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'chromium-mobile', 'More is the phone navigation')
  await page.route('**/api/status', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        version: '0.1.0',
        server_time: '2026-11-25T10:00:00Z',
        parts: { backend: { state: 'running', detail: null } },
        disk_free_bytes: 1024,
        offline_ok: true,
      }),
    }),
  )

  await page.goto('/customers')
  await page.getByRole('navigation', { name: 'التنقل الرئيسي' }).last().getByText('المزيد').click()
  await page.getByRole('dialog', { name: 'المزيد' }).getByText('الحالة').click()

  await expect(page).toHaveURL(/\/status$/)
  await expect(page.getByRole('heading', { name: 'حالة النظام' })).toBeVisible()
})

test('fits a 320 px phone without horizontal clipping', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/customers')
  await expect(page.getByRole('heading', { name: 'العملاء' })).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
})

test('edits an existing customer with the Arabic form', async ({ page }) => {
  const updated = { ...customers.items[0], full_name: 'أحمد علي المحدّث', block: 'البلوك 5' }
  await page.route('**/api/customers/c1', (route) => {
    if (route.request().method() === 'PATCH') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(updated) })
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(customers.items[0]),
    })
  })
  await page.route('**/api/customers/c1/attachments', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], page: 1, page_size: 50, total: 0, pages: 0 }),
    }),
  )

  await page.goto('/customers/c1')
  await expect(page.getByRole('heading', { name: 'أحمد علي' })).toBeVisible()
  await page.getByRole('button', { name: 'تعديل' }).click()
  await page.getByLabel('الاسم').fill('أحمد علي المحدّث')
  await page.getByLabel('البلوك').fill('البلوك 5')
  await page.getByLabel('ملاحظات').fill('ملاحظة جديدة')
  await page.getByRole('button', { name: 'حفظ العميل' }).click()

  await expect(page.getByRole('heading', { name: 'أحمد علي المحدّث' })).toBeVisible()
  await expect(page.getByText('البلوك: البلوك 5')).toBeVisible()
})


test('administrator changes the Arabic app settings', async ({ page }) => {
  let saved: Record<string, unknown> | null = null
  await page.route('**/api/settings', (route) => {
    if (route.request().method() === 'PUT') {
      saved = route.request().postDataJSON() as Record<string, unknown>
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...settings, app_name: 'سجل المكتب', max_file_size_mb: 5 }),
      })
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(settings),
    })
  })

  await page.goto('/settings')
  await expect(page.getByRole('heading', { name: 'الإعدادات' })).toBeVisible()
  await page.getByLabel(/اسم التطبيق/).fill('سجل المكتب')
  await page.getByLabel(/الحد الأقصى لحجم الملف/).fill('5')
  await page.getByRole('button', { name: 'حفظ الإعدادات' }).click()

  await expect(page.getByRole('note')).toContainText('أزله وأعد إضافته')
  expect(saved).not.toBeNull()
  expect(saved?.max_file_size_mb).toBe(5)
})

test('administrator sees the Arabic activity log', async ({ page }) => {
  await page.route('**/api/audit/events*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [auditEvent], page: 1, page_size: 50, total: 1, pages: 1 }),
    }),
  )

  await page.goto('/activity')
  await expect(page.getByRole('heading', { name: 'النشاط' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'تعديل الإعدادات' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'مدير المكتب' })).toBeVisible()
})


test('staff see the active Arabic file policy', async ({ page }) => {
  await page.route('**/api/backup/settings', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(backupSettings) }),
  )
  await page.route('**/api/backup/status*', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(backupStatus) }),
  )
  await page.route('**/api/settings/public', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ...settings, allowed_extensions: ['.pdf'], max_file_size_mb: 5 }),
    }),
  )
  await page.route('**/api/customers/c1', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(customers.items[0]),
    }),
  )
  await page.route('**/api/customers/c1/attachments', (route) => {
    if (route.request().method() === 'POST') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          stored_count: 0,
          rejected_count: 1,
          results: [
            {
              filename: 'big.pdf',
              status: 'rejected',
              code: 'file_too_large',
              detail: 'حجم الملف يتجاوز الحد النشط (5 م.ب).',
            },
          ],
        }),
      })
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    })
  })

  await page.goto('/customers/c1')
  await expect(page.getByText(/حتى 5 م\.ب لكل ملف/)).toBeVisible()
  const files = page.getByLabel('الملفات')
  await expect(files).toHaveAttribute('accept', '.pdf')
  await files.setInputFiles({
    name: 'big.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.alloc(6 * 1024 * 1024),
  })
  await page.getByRole('button', { name: 'رفع', exact: true }).click()
  await expect(page.getByText(/الحد النشط \(5 م\.ب\)/)).toBeVisible()
})


test('administrator controls the Arabic backup policy', async ({ page }) => {
  let saved: Record<string, unknown> | null = null
  await page.route('**/api/backup/settings', (route) => {
    if (route.request().method() === 'PUT') {
      saved = route.request().postDataJSON() as Record<string, unknown>
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...backupSettings, ...saved, version: 2 }),
      })
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(backupSettings),
    })
  })

  await page.goto('/backup')
  await expect(page.getByRole('heading', { name: 'النسخ الاحتياطي' })).toBeVisible()
  await expect(page.getByText('سليم')).toBeVisible()
  await page.getByLabel(/وقت النسخ اليومي/).fill('03:15')
  await page.getByLabel(/عدد النسخ الناجحة/).fill('14')
  await page.getByRole('button', { name: 'حفظ الإعدادات' }).click()

  await expect(page.getByText('2026-11-26_020000')).toBeVisible()
  expect(saved?.schedule_time).toBe('03:15')
  expect(saved?.retention_sets).toBe(14)
})

test('administrator sees a missing backup warning', async ({ page }) => {
  await page.route('**/api/backup/status*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ...backupStatus,
        state: 'missing',
        last_success: null,
        last_attempt: null,
        warnings: [{ code: 'missing_backup', message: 'لا توجد نسخة احتياطية ناجحة بعد.' }],
      }),
    }),
  )

  await page.goto('/backup')
  await expect(page.getByText('مفقود')).toBeVisible()
  await expect(page.getByText('لا توجد نسخة احتياطية ناجحة بعد.')).toBeVisible()
})
