import { expect, test } from '@playwright/test'

// Vỏ quản trị (T1): chỉ nền sáng dù máy đặt nền tối, chữ tiếng Việt, logo cửa hàng, chữ IBM Plex Sans.
test('trang đăng nhập sáng màu và tiếng Việt', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/admin/login')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible()
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).not.toBe('rgb(20, 20, 20)')
  // Nền trang là --c-canvas (#f6f7f9), không phải xám tối của Payload.
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)).toBe('rgb(246, 247, 249)')
  await expect(page.getByRole('img', { name: 'Quốc Khánh Computer' })).toBeVisible()
})

test('chữ dùng IBM Plex Sans', async ({ page }) => {
  await page.goto('/admin/login')
  // Form đăng nhập (và provider đặt biến chữ) dựng xong khoảng 200ms sau sự kiện load: đợi nó trước khi đo.
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/IBM Plex Sans/)
})
