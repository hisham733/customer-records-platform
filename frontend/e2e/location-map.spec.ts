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

const settings = {
  app_name: 'سجل العملاء',
  app_short_name: 'السجل',
  allowed_extensions: ['.pdf'],
  max_file_size_mb: 30,
  max_file_size_bytes: 31457280,
  version: 1,
  updated_at: '',
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: admin }) }),
  )
  await page.route('**/api/branding', (route) => route.fulfill({ status: 304 }))
  await page.route('**/api/branding/**', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/settings/public', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(settings) }),
  )
  await page.route('**/tile.openstreetmap.org/**', (route) => route.abort())
})

test('picks the current location from the map and saves the coordinates', async ({ page }) => {
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: 24.7, longitude: 46.6 })
  await page.goto('/customers/new')

  await page.getByRole('button', { name: 'اختيار من الخريطة' }).click()
  const dialog = page.getByRole('dialog', { name: 'اختيار الموقع من الخريطة' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.leaflet-container')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'تأكيد الموقع' })).toBeDisabled()

  await dialog.getByRole('button', { name: 'موقعي الحالي' }).click()
  await expect(dialog.getByText('24.700000, 46.600000')).toBeVisible()
  await dialog.getByRole('button', { name: 'تأكيد الموقع' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('24.700000, 46.600000')).toBeVisible()
})
