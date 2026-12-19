import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test'

import { GALLERY } from './gallery'

type SearchItem = { id: string; slug: string; name: string }

/** Product page of a product that e2e-prepare gave photos to (CAM-001 has three). */
async function openGalleryProduct(page: Page, key: keyof typeof GALLERY) {
  const items = (await (await page.request.get('/search-index.json')).json()) as SearchItem[]
  const item = items.find((i) => i.name === GALLERY[key].name)
  expect(item, GALLERY[key].name).toBeTruthy()
  await page.goto(`/san-pham/${item!.slug}`)
  await page.waitForLoadState('networkidle') // let React hydrate before using the mouse
  return item!
}

/** The product e2e-prepare gave a sale end date a week ahead (the biggest deal). */
async function saleEndsSlug(request: APIRequestContext): Promise<string> {
  const res = await request.get('/api/products?where[saleEndsAt][exists]=true&depth=0&limit=1')
  expect(res.ok()).toBe(true)
  const { docs } = (await res.json()) as { docs: { slug: string }[] }
  expect(docs.length).toBe(1)
  return docs[0].slug
}

const mainPhoto = (page: Page) => page.getByRole('button', { name: /^Phóng to ảnh / })
const thumbs = (page: Page) => page.getByRole('list', { name: 'Ảnh sản phẩm' }).getByRole('button')

test.describe('trang sản phẩm, chuột thật 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('kính lúp: rê ảnh lớn thì ảnh phóng theo con trỏ, rời ra thì về, bấm vẫn mở ảnh lớn', async ({ page }) => {
    await openGalleryProduct(page, 'three')
    const main = mainPhoto(page)
    const img = main.locator('img')
    await expect(img).toHaveCount(1)
    const hint = main.getByText('Rê chuột để phóng to')
    await expect(hint).toBeVisible()
    expect(await img.evaluate((el) => getComputedStyle(el).transform)).toBe('none')
    // At rest the photo asks for its shown size (the LCP image stays small); the zoom's large candidate only on hover.
    await expect(img).toHaveAttribute('sizes', '(min-width: 1024px) 560px, 100vw')

    const box = (await main.boundingBox())!
    await page.mouse.move(box.x + box.width / 4, box.y + box.height / 4)
    await page.mouse.move(box.x + box.width / 4 + 1, box.y + box.height / 4 + 1)
    // Really magnified (the drawn box grows), not just a transform on paper.
    await expect.poll(async () => (await img.boundingBox())!.width).toBeGreaterThan(box.width * 1.8)
    await expect(img).toHaveAttribute('sizes', '(min-width: 1024px) 1064px, 100vw')
    expect(await img.evaluate((el) => getComputedStyle(el).transform)).not.toBe('none')
    // The zoom follows the pointer: the origin sits about a quarter of the way in on both axes.
    const [ox, oy] = (await img.evaluate((el) => getComputedStyle(el).transformOrigin)).split(' ').map(parseFloat)
    expect(Math.abs(ox - box.width / 4)).toBeLessThan(box.width * 0.05)
    expect(Math.abs(oy - box.height / 4)).toBeLessThan(box.height * 0.05)
    await expect.poll(() => hint.evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.1)

    await page.mouse.move(2, 2)
    await expect.poll(() => img.evaluate((el) => getComputedStyle(el).transform)).toBe('none')

    await main.click()
    await expect(page.getByRole('dialog', { name: /^Ảnh / })).toBeVisible()
  })

  test('ảnh nhỏ: rê 120ms mới đổi, lướt qua thì không đổi, bấm đổi ngay', async ({ page }) => {
    await page.clock.install()
    await openGalleryProduct(page, 'three')
    // From here on, timers only run when the test says so.
    await page.clock.pauseAt(Date.now() + 5_000)
    const t = thumbs(page)
    await expect(t).toHaveCount(3)
    await expect(t.nth(0)).toHaveAttribute('aria-current', 'true')
    const photo = mainPhoto(page).locator('img').last()

    // Passing over a thumbnail on the way somewhere else does not switch the photo.
    await t.nth(2).hover()
    await page.clock.runFor(100)
    await page.mouse.move(2, 2)
    await page.clock.runFor(500)
    await expect(t.nth(0)).toHaveAttribute('aria-current', 'true')
    await expect(photo).toHaveAttribute('src', /e2e-gallery-1-/)

    // Resting on it does, after 120ms.
    await t.nth(1).hover()
    await page.clock.runFor(100)
    await expect(t.nth(0)).toHaveAttribute('aria-current', 'true')
    await page.clock.runFor(40)
    await expect(t.nth(1)).toHaveAttribute('aria-current', 'true')
    await expect(photo).toHaveAttribute('src', /e2e-gallery-2-/)
    // Crossfade: the old photo stays under the new one while it fades in, and is dropped once the fade is over.
    const layers = mainPhoto(page).locator('img')
    await expect(layers).toHaveCount(2)
    await expect.poll(() => photo.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    await page.clock.runFor(200)
    await expect(layers).toHaveCount(1)

    // Click (keyboard here, so no hover is involved): right away, no timer.
    await page.mouse.move(2, 2)
    await t.nth(2).focus()
    await page.keyboard.press('Enter')
    await expect(t.nth(2)).toHaveAttribute('aria-current', 'true')
    await expect(photo).toHaveAttribute('src', /e2e-gallery-3-/)
  })

  test('ảnh nhỏ: đổi liên tiếp khi ảnh mới chưa tải xong thì ảnh đang hiện vẫn ở đó', async ({ page }) => {
    await openGalleryProduct(page, 'three')
    // From here on the full-size photos 2 and 3 do not arrive until the test lets them (their thumbnails already have).
    const held: Route[] = []
    let hold = true
    await page.route(/e2e-gallery-[23]-/, (route) => (hold ? void held.push(route) : route.continue()))
    const t = thumbs(page)
    for (const n of [1, 2]) {
      await t.nth(n).focus()
      await page.keyboard.press('Enter')
    }
    await expect(t.nth(2)).toHaveAttribute('aria-current', 'true')
    const layers = mainPhoto(page).locator('img')
    const first = layers.and(page.locator('img[src*="e2e-gallery-1-"]'))
    await expect(first).toHaveCount(1)
    expect(await first.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
    await expect(layers.last()).toHaveAttribute('src', /e2e-gallery-3-/)

    hold = false
    for (const r of held) await r.continue()
    await expect(layers).toHaveCount(1)
    await expect(layers).toHaveAttribute('src', /e2e-gallery-3-/)
  })

  test('thanh mua máy tính: hiện khi nút mua đã cuộn khuất, ẩn khi về đầu trang, không che chân trang', async ({ page }) => {
    const item = await openGalleryProduct(page, 'three')
    const bar = page.getByTestId('sticky-buy')
    const add = bar.getByRole('button', { includeHidden: true })
    await expect(bar).toHaveAttribute('aria-hidden', 'true')
    await expect(add).toHaveAttribute('tabindex', '-1')
    await expect(bar).not.toBeInViewport()

    await page.evaluate(() => window.scrollTo(0, 1500))
    await expect(bar).not.toHaveAttribute('aria-hidden', 'true')
    await expect(bar).toBeInViewport({ ratio: 1 })
    await expect(add).not.toHaveAttribute('tabindex', '-1')
    await expect(bar).toContainText(item.name)
    await expect(bar).toContainText(/[\d.]+₫|Liên hệ báo giá/)
    await expect(bar.locator('img')).toHaveCount(1)

    await add.click()
    await expect(page.getByText(/^Đã thêm /)).toBeVisible()
    await expect(page.locator('header').getByRole('button', { name: /Giỏ hàng\s*,?\s*1 sản phẩm/ })).toBeVisible()

    // At the very end of the page the footer's last line stays above the bar.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect
      .poll(async () => {
        const b = (await bar.boundingBox())!
        const f = (await page.getByRole('contentinfo').getByRole('link').last().boundingBox())!
        return b.y - (f.y + f.height)
      })
      .toBeGreaterThanOrEqual(0)

    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(bar).toHaveAttribute('aria-hidden', 'true')
    await expect(add).toHaveAttribute('tabindex', '-1')
    await expect(bar).not.toBeInViewport()
  })

  test('hộp giá: "Tiết kiệm" và ngày hết giá giảm của sản phẩm đang giảm', async ({ page, request }) => {
    await page.goto(`/san-pham/${await saleEndsSlug(request)}`)
    const box = page.getByTestId('price-box')
    await expect(box).toContainText(/Tiết kiệm [\d.]+₫/)
    await expect(box.locator('[data-sale-ends]')).toHaveText(/^Giá giảm đến hết \d{2}\/\d{2}$/)
    expect(await box.innerText()).not.toMatch(/Còn \d+ chiếc/)
  })

  test('hộp giá: ngày hết giá đã qua thì không hiện dòng đó', async ({ page, request }) => {
    const slug = await saleEndsSlug(request)
    await page.clock.setFixedTime(new Date(Date.now() + 30 * 86_400_000))
    await page.goto(`/san-pham/${slug}`)
    const box = page.getByTestId('price-box')
    await expect(box).toContainText(/Tiết kiệm/)
    await expect(box.locator('[data-sale-ends]')).toHaveCount(0)
  })
})

test.describe('trang sản phẩm, điện thoại 390×844', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('không có thanh mua máy tính, thanh mua điện thoại vẫn như cũ', async ({ page }) => {
    await openGalleryProduct(page, 'three')
    await page.evaluate(() => window.scrollTo(0, 1500))
    await expect(page.getByTestId('sticky-buy')).toBeHidden()
    await expect(page.getByRole('button', { name: /^Thêm vào giỏ$|^Đặt trước$|^Hết hàng$/ }).last()).toBeInViewport()
  })
})
