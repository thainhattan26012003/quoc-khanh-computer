import { expect, test } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }

test('anonymous visitors are sent to the admin login', async ({ page }) => {
  await page.goto('/nhanh/bao-cao')
  // The redirect streams from under Suspense, and the first dev compile of the admin login is slow.
  await expect(page).toHaveURL(/\/admin\/login/, { timeout: 45_000 })
})

test('staff see the stock summary and an Excel link to the reports endpoint', async ({ page }) => {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)

  await page.goto('/nhanh/bao-cao')
  await expect(page.getByRole('heading', { name: 'Báo cáo kho' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Bảng nhập xuất tồn' })).toBeVisible()
  const link = page.getByRole('link', { name: 'Tải Excel' })
  await expect(link).toHaveAttribute('href', /^\/api\/stock-movements\/reports\/nhap-xuat-ton\?/)

  const res = await page.request.get((await link.getAttribute('href'))!)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('spreadsheetml.sheet')
})

test('staff open the gross profit and purchase invoice tabs, each with its Excel link', async ({ page }) => {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)

  await page.goto('/nhanh/bao-cao?tab=lai-gop')
  await expect(page.getByRole('region', { name: 'Bảng lãi gộp' })).toBeVisible()
  const profit = page.getByRole('link', { name: 'Tải Excel' })
  await expect(profit).toHaveAttribute('href', /^\/api\/stock-movements\/reports\/lai-gop\?.*group=day/)
  expect((await page.request.get((await profit.getAttribute('href'))!)).status()).toBe(200)

  await page.goto('/nhanh/bao-cao?tab=mua-vao')
  await expect(page.getByRole('region', { name: 'Bảng kê mua vào' })).toBeVisible()
  const invoices = page.getByRole('link', { name: 'Tải Excel' })
  await expect(invoices).toHaveAttribute('href', /^\/api\/stock-movements\/reports\/bang-ke-mua-vao\?/)
  const res = await page.request.get((await invoices.getAttribute('href'))!)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('spreadsheetml.sheet')
})
