import { expect, test, type Locator, type Page } from '@playwright/test'

import { GALLERY } from './gallery'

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

type SearchItem = { id: string; slug: string; name: string }
const searchItems = async (page: Page) => (await (await page.request.get('/search-index.json')).json()) as SearchItem[]

/** The card of a product that e2e-prepare gave photos to, found through the search page. */
async function galleryCard(page: Page, key: keyof typeof GALLERY) {
  const item = (await searchItems(page)).find((i) => i.name === GALLERY[key].name)
  expect(item, GALLERY[key].name).toBeTruthy()
  await page.goto(`/tim-kiem?q=${encodeURIComponent(item!.name)}`)
  const card = page.locator('[data-testid="product-card"]:visible').filter({ has: page.locator(`a[href="/san-pham/${item!.slug}"]`) })
  await expect(card).toHaveCount(1)
  return card
}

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
    // The e2e seed skips images (only the GALLERY products get photos), so most cards are the "no photo" case.
    const card = featured(page)
      .filter({ hasNot: page.locator('[data-media] img') })
      .first()
    const media = card.locator('[data-media]')
    await expect(media.locator('svg').first()).toBeVisible()
    const box = (await media.boundingBox())!
    expect(box.height).toBeGreaterThan(100)
    await expect(card.locator('[data-dots]')).toHaveCount(0)
  })

  test('thẻ 1 ảnh: có ảnh, không có vạch đổi ảnh', async ({ page }) => {
    const card = await galleryCard(page, 'one')
    await expect(card.locator('[data-media] img')).toHaveCount(1)
    await expect(card.locator('[data-dots]')).toHaveCount(0)
  })

  test('thẻ 3 ảnh: rê từ trái sang phải đổi ảnh, rời thẻ về ảnh đầu', async ({ page }) => {
    const card = await galleryCard(page, 'three')
    await page.waitForLoadState('networkidle') // let React hydrate before moving the mouse
    await expect(card.locator('[data-dots] > span')).toHaveCount(3)
    const img = card.locator('[data-media] img')
    const first = (await img.getAttribute('src'))!
    expect(first).toMatch(/e2e-gallery-1/)
    const box = (await card.locator('[data-media]').boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width / 6, y)
    await expect(img).toHaveAttribute('src', first)
    await page.mouse.move(box.x + (box.width * 5) / 6, y, { steps: 5 })
    await expect(img).toHaveAttribute('src', /e2e-gallery-3/)
    await page.mouse.move(2, 2)
    await expect(img).toHaveAttribute('src', first)
  })

  test('khay so sánh: 4 id sửa tay còn 3, id được mã hóa, khay không che chân trang', async ({ page }) => {
    const [a, b, c] = (await searchItems(page)).map((i) => i.id)
    await page.addInitScript((v) => window.localStorage.setItem('qk-compare', v), JSON.stringify([a, b, 'x&y', c]))
    await page.goto('/')
    const go = page.getByRole('link', { name: 'So sánh (3)' })
    await expect(go).toBeVisible()
    await expect(go).toHaveAttribute('href', `/so-sanh?ids=${a},${b},x%26y`)

    const tray = page.getByTestId('compare-tray')
    // Gap between the bottom of `l` and the top of the tray, with the page scrolled to the very end.
    const gapAbove = (l: Locator) => async () => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      const t = (await tray.boundingBox())!
      const f = (await l.boundingBox())!
      return t.y - (f.y + f.height)
    }
    const footer = page.getByRole('contentinfo')
    // Desktop: the whole footer ends above the tray.
    await expect.poll(gapAbove(footer)).toBeGreaterThanOrEqual(-0.5)
    // Phone: the footer's own bottom padding sits under the bottom bar; its last line stays above the tray.
    await page.setViewportSize({ width: 390, height: 844 })
    await expect.poll(gapAbove(footer.getByRole('link').last())).toBeGreaterThanOrEqual(0)
  })
})

test.describe('điện thoại 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('ảnh bay vào giỏ ở thanh đáy khi giỏ trên header không hiện', async ({ page }) => {
    // Record what flyToCart animates: the clone's start box and its keyframes.
    await page.addInitScript(() => {
      const animate = Element.prototype.animate
      Element.prototype.animate = function (this: Element, keyframes, options) {
        if (this.parentElement === document.body && this.getAttribute('aria-hidden') === 'true') {
          Object.assign(window, { __fly: { keyframes, rect: this.getBoundingClientRect().toJSON() } })
        }
        return animate.call(this, keyframes, options)
      }
    })
    const card = await galleryCard(page, 'three')
    await page.waitForLoadState('networkidle')
    await page.addStyleTag({ content: 'header [data-cart-target] { visibility: hidden }' })
    await card.getByRole('button', { name: /^Thêm .* vào giỏ$/ }).click()

    const fly = (await (await page.waitForFunction(() => (window as unknown as { __fly?: unknown }).__fly)).jsonValue()) as {
      keyframes: { transform: string }[]
      rect: { x: number; y: number; width: number; height: number }
    }
    const [, dx, dy] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(fly.keyframes.at(-1)!.transform)!.map(Number)
    const end = { x: fly.rect.x + fly.rect.width / 2 + dx, y: fly.rect.y + fly.rect.height / 2 + dy }
    const bar = (await page.getByRole('navigation', { name: 'Thanh điều hướng dưới' }).locator('[data-cart-target]').boundingBox())!
    expect(Math.abs(end.x - (bar.x + bar.width / 2))).toBeLessThan(1)
    expect(Math.abs(end.y - (bar.y + bar.height / 2))).toBeLessThan(1)
  })
})
