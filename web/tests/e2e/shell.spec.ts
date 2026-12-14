import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const width of [390, 1440]) {
  test(`không tràn ngang ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    expect(overflow).toBe(true)
  })
}

test('footer có MST lấy từ settings', async ({ page }) => {
  await page.goto('/')
  const footer = page.getByRole('contentinfo')
  await expect(footer).toContainText('MST: 0000000000')
  await expect(footer).toContainText('Công ty Test')
  await expect(footer).toContainText('Hải Châu, Đà Nẵng')
  await expect(footer.getByRole('link', { name: 'Chính sách bảo hành' })).toBeVisible()
  await expect(footer.getByRole('link', { name: /Bộ Công Thương/ })).toBeVisible()
})

test('Tab đầu tiên focus vào skip link', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Bỏ qua tới nội dung chính' })
  await expect(skip).toBeFocused()
})

test('thanh dưới mobile có 4 nút cao >= 44px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  const bar = page.getByRole('navigation', { name: 'Thanh điều hướng dưới' })
  await expect(bar).toBeVisible()
  const items = bar.locator('a, button')
  await expect(items).toHaveCount(4)
  for (const label of ['Danh mục', 'Tìm kiếm', 'Zalo', 'Giỏ']) {
    const box = await bar.getByRole(label === 'Zalo' ? 'button' : 'button', { name: new RegExp(label) }).or(bar.getByRole('link', { name: new RegExp(label) })).first().boundingBox()
    expect(box, label).not.toBeNull()
    expect(box!.height).toBeGreaterThanOrEqual(44)
  }
})

test('thanh dưới ẩn trên desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('navigation', { name: 'Thanh điều hướng dưới' })).toBeHidden()
})

test('mega menu Laptop: mở bằng click, Esc đóng và trả focus', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const btn = page.getByRole('button', { name: 'Laptop', exact: true })
  await btn.click()
  await expect(btn).toHaveAttribute('aria-expanded', 'true')
  const panelId = await btn.getAttribute('aria-controls')
  await expect(page.locator(`#${panelId}`)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(btn).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator(`#${panelId}`)).toBeHidden()
  await expect(btn).toBeFocused()
})

test.describe('màn cảm ứng (tablet ngang)', () => {
  test.use({ hasTouch: true, viewport: { width: 1180, height: 820 } })

  test('mega menu: chạm lần hai vào nút đang mở thì đóng', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle') // let React hydrate before tapping
    const btn = page.getByRole('button', { name: 'Laptop', exact: true })
    const panel = page.locator(`#${await btn.getAttribute('aria-controls')}`)
    await btn.tap()
    await expect(btn).toHaveAttribute('aria-expanded', 'true')
    await expect(panel).toBeVisible()
    await btn.tap()
    await expect(btn).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).toBeHidden()
  })
})

test('nút Zalo chính hiển thị nhãn theo ownerDisplayName', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Hỏi Khánh qua Zalo' }).first()).toBeEnabled()
})

test('giỏ hàng: badge ẩn khi rỗng, localStorage hỏng được reset', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('qk-cart-v1', '{not json'))
  await page.goto('/')
  await expect(page.getByRole('button', { name: /Giỏ hàng/ }).first()).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qk-cart-v1'))).toBe('[]')
})

for (const width of [390, 1440]) {
  test(`axe: không lỗi serious/critical ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    // The home hero fades in once on load; axe must not sample colors mid-fade.
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
    const results = await new AxeBuilder({ page }).analyze()
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}

test('khu quản trị /admin vẫn hoạt động cùng cacheComponents', async ({ page }) => {
  const res = await page.goto('/admin/login')
  expect(res?.status()).toBe(200)
  await expect(page.locator('input[type="email"], input[name="email"]').first()).toBeVisible()
})

test('mega menu mở bằng bàn phím thì không có hiệu ứng, bằng click thì có', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const btn = page.getByRole('button', { name: 'Laptop', exact: true })
  const panel = page.locator(`#${await btn.getAttribute('aria-controls')}`)
  // retry until React has hydrated the handlers
  await expect(async () => {
    await btn.focus()
    await page.keyboard.press('Enter')
    await expect(panel).toBeVisible({ timeout: 500 })
  }).toPass()
  await expect(panel).toHaveAttribute('data-instant', 'true')
  expect(await panel.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
  await page.keyboard.press('Escape')
  await btn.focus()
  await page.keyboard.press('ArrowDown')
  await expect(panel).toHaveAttribute('data-instant', 'true')
  await page.keyboard.press('Escape')
  await btn.click()
  await expect(panel).toHaveAttribute('data-instant', 'false')
  expect(await panel.evaluate((el) => getComputedStyle(el).animationName)).not.toBe('none')
})

test('clipboard lỗi: hộp văn bản dự phòng có nhãn và không vi phạm axe', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Hỏi Khánh qua Zalo' }).first().click()
  const box = page.getByRole('textbox', { name: 'Nội dung để dán vào Zalo' })
  await expect(box).toBeVisible()
  await expect(box).not.toHaveValue('')
  await page.waitForTimeout(800) // let the toast finish its 400ms enter animation (axe reads blended colours)
  const results = await new AxeBuilder({ page }).analyze()
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 160)).join(' | ')}`)).toEqual([])
})
