import { expect, test } from '@playwright/test'

// The seed names the product "Chuột Logitech G304 Lightspeed", so its slug carries the suffix.
const SLUG = 'chuot-logitech-g304-lightspeed'
const URL_PATH = `/san-pham/${SLUG}`

import type { Page } from '@playwright/test'

/** `/` is bound after hydration, so retry until the popover is really open. */
async function openWithSlash(page: Page) {
  await expect(async () => {
    if ((await page.getByRole('combobox').count()) === 0) await page.keyboard.press('/')
    await expect(page.getByRole('combobox')).toBeFocused({ timeout: 1000 })
  }).toPass()
}

test('JSON-LD Product có tên, giá VND và tình trạng hàng', async ({ page }) => {
  await page.goto(URL_PATH)
  const raw = await page.locator('script[type="application/ld+json"]').first().textContent()
  const ld = JSON.parse(raw ?? '{}')
  expect(ld['@type']).toBe('Product')
  expect(ld.name).toContain('G304')
  expect(ld.offers.priceCurrency).toBe('VND')
  expect(ld.offers.price).toBe(690000)
  expect(ld.offers.availability).toBe('https://schema.org/InStock')
})

test('Thêm vào giỏ: badge tăng 1 và có toast', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(URL_PATH)
  await page.waitForLoadState('networkidle') // let React hydrate before clicking
  await page.getByRole('button', { name: 'Thêm vào giỏ' }).click()
  await expect(page.getByRole('button', { name: /Giỏ hàng\s*,?\s*1 sản phẩm/ }).first()).toBeVisible()
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Đã thêm' })).toBeVisible()
})

test('nút Zalo sao chép tên sản phẩm và mở zalo.me', async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(URL_PATH)
  // zalo.me redirects to a login page; stub the network so the popup URL stays what the app opened.
  await context.route(/zalo\.me/, (r) => r.fulfill({ body: 'ok', contentType: 'text/html' }))
  const popup = page.waitForEvent('popup')
  await page.locator('main').getByRole('button', { name: /Zalo/ }).first().click()
  const p = await popup
  expect(p.url()).toContain('https://zalo.me/')
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('Logitech G304')
  expect(text).toContain(URL_PATH)
})

test('không hiện khối trả góp khi cờ đang tắt', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(URL_PATH)
  await expect(page.getByRole('list', { name: 'Dịch vụ' }).getByText('Giao và lắp đặt tận nơi')).toBeVisible()
  await expect(page.getByText(/trả góp/i)).toHaveCount(0)
})

test('bảng thông số và sản phẩm liên quan hiển thị', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(URL_PATH)
  await expect(page.getByRole('table')).toBeVisible()
  const related = page.getByRole('region', { name: 'Sản phẩm liên quan' })
  await expect(related.locator('[data-testid="product-card"]')).toHaveCount(4)
})

test('slug lạ trả 404', async ({ page }) => {
  const res = await page.goto('/san-pham/khong-ton-tai-xyz')
  expect(res?.status()).toBe(404)
})

test('phím / mở tìm kiếm, gõ không dấu, mũi tên xuống + Enter vào trang sản phẩm', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  await openWithSlash(page)
  const box = page.getByRole('combobox')
  await box.fill('chuot logitec')
  await expect(page.getByRole('option').first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(box).toHaveAttribute('aria-activedescendant', /.+/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/san-pham/${SLUG}$`))
})

test('Esc đóng popover và trả focus về nút tìm kiếm', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const trigger = page.getByRole('button', { name: /Tìm kiếm sản phẩm/ })
  await trigger.click()
  await expect(page.getByRole('combobox')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('Enter không chọn mục nào thì sang /tim-kiem?q=; trang kết quả có lưới thẻ', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  await openWithSlash(page)
  await page.getByRole('combobox').fill('logitech')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/tim-kiem\?q=logitech/)
  await expect(page.locator('[data-testid="product-card"]:visible').first()).toBeVisible()
  await expect(page).toHaveTitle(/Tìm "logitech" \| Quốc Khánh Computer/)
})

test('/tim-kiem không có kết quả hiện trạng thái rỗng với nút Zalo', async ({ page }) => {
  await page.goto('/tim-kiem?q=zzzzqqqq')
  await expect(page.locator('main').getByText('Không tìm thấy sản phẩm')).toBeVisible()
  await expect(page.locator('main').getByRole('button', { name: /Zalo/ })).toBeVisible()
})

test('/search-index.json trả danh sách SearchItem', async ({ request }) => {
  const res = await request.get('/search-index.json')
  expect(res.ok()).toBe(true)
  const items = await res.json()
  expect(items.length).toBeGreaterThan(5)
  expect(items[0]).toHaveProperty('slug')
})

test('Tab tới nút đóng rồi Esc: đóng popover, focus về nút tìm kiếm; ô nhập có viền focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const trigger = page.getByRole('button', { name: /Tìm kiếm sản phẩm/ })
  await trigger.click()
  const box = page.getByRole('combobox')
  await expect(box).toBeFocused()
  const ring = await box.evaluate((el) => {
    const f = getComputedStyle(el.parentElement!)
    return { style: f.outlineStyle, width: f.outlineWidth }
  })
  expect(ring.style).not.toBe('none')
  expect(parseFloat(ring.width)).toBeGreaterThanOrEqual(2)
  await page.keyboard.press('Tab')
  const close = page.getByRole('button', { name: 'Đóng tìm kiếm' })
  await expect(close).toBeFocused()
  const cr = await close.evaluate((el) => getComputedStyle(el).outlineStyle)
  expect(cr).not.toBe('none')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await expect(trigger).toBeFocused()
})
