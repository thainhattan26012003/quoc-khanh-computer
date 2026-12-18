import { expect, test, type Locator, type Page } from '@playwright/test'

test('so sánh: id rác cho trạng thái trống, id trùng cho đúng 2 cột', async ({ page, request }) => {
  const empty = await page.goto('/so-sanh?ids=abc,0,,999999')
  expect(empty?.status()).toBe(200)
  await expect(page.getByText('Chưa có sản phẩm để so sánh')).toBeVisible()
  await expect(page.locator('main').getByRole('link', { name: 'Về trang chủ' })).toBeVisible()

  const items = (await (await request.get('/search-index.json')).json()) as { id: string; slug: string }[]
  expect(items.length).toBeGreaterThanOrEqual(2)
  const [a, b] = [items[0].id, items[1].id]
  const res = await page.goto(`/so-sanh?ids=${a},${a},${b}`)
  expect(res?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'So sánh sản phẩm' })).toBeVisible()
  await expect(page.getByTestId('compare-col')).toHaveCount(2)

  // Column order follows the URL, even against the database's (ascending id) order.
  const [lo, hi] = [...items].sort((x, y) => Number(x.id) - Number(y.id)).slice(0, 2) as { id: string; slug: string }[]
  await page.goto(`/so-sanh?ids=${hi.id},${lo.id}`)
  const hrefs = await page.getByTestId('compare-col').locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
  expect(hrefs).toEqual([`/san-pham/${hi.slug}`, `/san-pham/${lo.slug}`])
})

const featured = (page: Page) => page.locator('#home-featured [data-testid="product-card"]')
const opacityOf = (l: Locator) => l.evaluate((el) => Number(getComputedStyle(el).opacity))

test.describe('thẻ sản phẩm, chuột thật 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('rê thẻ hiện thông tin phụ', async ({ page }) => {
    await page.goto('/')
    const card = featured(page).first()
    await card.scrollIntoViewIfNeeded()
    const peek = card.locator('[data-peek]')
    await expect(peek).toContainText(/Bảo hành \d+ tháng/)
    expect(await opacityOf(peek)).toBeLessThan(0.1)
    await card.hover()
    await page.waitForTimeout(400)
    expect(await opacityOf(peek)).toBeGreaterThan(0.9)
  })

  test('thêm giỏ đổi nút', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle') // let React hydrate before clicking
    const btn = featured(page).locator('button[aria-label^="Thêm "]:enabled').first()
    await btn.click()
    await expect(btn).toHaveAttribute('data-done', 'true')
    // The real add is not held back by the animation: badge and toast are there right away.
    await expect(
      page.locator('header').getByRole('button', { name: /Giỏ hàng\s*,?\s*1 sản phẩm/ }),
    ).toBeVisible()
    await expect(page.getByText(/^Đã thêm /)).toBeVisible()
    await expect(btn).toHaveAccessibleName(/^Thêm .* vào giỏ$/)
    await page.waitForTimeout(1600)
    expect(await btn.getAttribute('data-done')).toBeNull()
  })

  test('khay so sánh', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const tick = (i: number) =>
      featured(page)
        .nth(i)
        .getByRole('checkbox', { name: /^So sánh/ })
    await tick(0).check()
    await tick(1).check()
    const go = page.getByRole('link', { name: 'So sánh (2)' })
    await expect(go).toBeVisible()
    await go.click()
    await expect(page).toHaveURL(/\/so-sanh\?ids=/)
    await expect(page.getByTestId('compare-col')).toHaveCount(2)

    await page.goto('/')
    await expect(tick(0)).toBeChecked()
    await tick(2).check()
    await expect(page.getByRole('link', { name: 'So sánh (3)' })).toBeVisible()
    await tick(3).click()
    await expect(page.getByText('Chỉ so sánh được tối đa 3 sản phẩm một lúc.')).toBeVisible()
    await expect(tick(3)).not.toBeChecked()
    await expect(page.getByRole('link', { name: 'So sánh (3)' })).toBeVisible()
  })

  test('thẻ không ảnh', async ({ page }) => {
    await page.goto('/')
    // The e2e seed skips images, so its products are the "no photo" case.
    const card = featured(page)
      .filter({ hasNot: page.locator('[data-media] img') })
      .first()
    const media = card.locator('[data-media]')
    await expect(media.locator('svg').first()).toBeVisible()
    const box = (await media.boundingBox())!
    expect(box.height).toBeGreaterThan(100)
    await expect(card.locator('[data-dots]')).toHaveCount(0)
  })
})
