import { expect, test } from '@playwright/test'

const branding = {
  accent_color: '#0b2239',
  accent_color_dark: '#7e8a96',
  accent_contrast: '#fff9f0',
  accent_contrast_dark: '#1e1915',
  logo_url: '/api/branding/logo.png?v=1',
  icons: {
    '180': '/api/branding/icon-180.png?v=1',
    '192': '/api/branding/icon-192.png?v=1',
    '512': '/api/branding/icon-512.png?v=1',
    maskable: '/api/branding/icon-maskable-512.png?v=1',
  },
  version: 1,
  updated_at: '',
  is_default: true,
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

test('loads branding and public settings once, without a background loop', async ({ page }) => {
  let brandingRequests = 0
  let settingsRequests = 0

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'not_authenticated', detail: 'login required' }),
    }),
  )
  await page.route('**/api/branding', (route) => {
    brandingRequests += 1
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { ETag: '"1"' },
      body: JSON.stringify(branding),
    })
  })
  await page.route('**/api/branding/**', (route) => route.fulfill({ status: 204 }))
  await page.route('**/api/settings/public', (route) => {
    settingsRequests += 1
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { ETag: '"1"' },
      body: JSON.stringify(settings),
    })
  })

  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'أهلاً بعودتك' })).toBeVisible()
  await page.waitForTimeout(7000)

  expect(brandingRequests).toBe(1)
  expect(settingsRequests).toBe(1)
})
