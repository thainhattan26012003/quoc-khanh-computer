import { expect, test, type Locator, type Page } from '@playwright/test'

import { formatVnd } from '../../src/lib/domain/money'
import { GALLERY } from './gallery'

test('so sánh: id rác cho trạng thái trống, id trùng cho đúng 2 cột', async ({ page, request }) => {
  // Exactly one copy of the page in the DOM at every moment (no streamed copy waiting hidden in `div#S:…`), counted
  // from the first parsed byte: a MutationObserver records the most copies of the heading ever present.
  await page.addInitScript(() => {
    const w = window as unknown as { __copies: number }
    w.__copies = 0
    new MutationObserver(() => {
      const n = [...document.querySelectorAll('h1')].filter((h) => h.textContent === 'So sánh sản phẩm').length
      w.__copies = Math.max(w.__copies, n)
    }).observe(document, { childList: true, subtree: true })
  })
  const copies = () => page.evaluate(() => (window as unknown as { __copies: number }).__copies)
  const main = page.locator('main')

  const empty = await page.goto('/so-sanh?ids=abc,0,,999999')
  expect(empty?.status()).toBe(200)
  await expect(main.getByText('Chưa có sản phẩm để so sánh')).toBeVisible()
  await expect(main.getByRole('link', { name: 'Về trang chủ' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(await copies()).toBe(1)

  const items = (await (await request.get('/search-index.json')).json()) as { id: string; slug: string }[]
  expect(items.length).toBeGreaterThanOrEqual(2)
  const [a, b] = [items[0].id, items[1].id]
  const res = await page.goto(`/so-sanh?ids=${a},${a},${b}`)
  expect(res?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'So sánh sản phẩm' })).toBeVisible()
  await expect(main.getByTestId('compare-col')).toHaveCount(2)
  await page.waitForLoadState('networkidle')
  expect(await copies()).toBe(1)

  // Column order follows the URL, even against the database's (ascending id) order.
  const [lo, hi] = [...items].sort((x, y) => Number(x.id) - Number(y.id)).slice(0, 2) as { id: string; slug: string }[]
  await page.goto(`/so-sanh?ids=${hi.id},${lo.id}`)
  await expect(main.getByTestId('compare-col')).toHaveCount(2)
  const hrefs = await main.getByTestId('compare-col').locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))
  expect(hrefs).toEqual([`/san-pham/${hi.slug}`, `/san-pham/${lo.slug}`])
})

test('so sánh trên điện thoại 390px: 3 sản phẩm vừa màn hình, không phải cuộn ngang; tên thông số nằm trên giá trị', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // Seed products: they have a category and spec rows. Products other specs create (no category) come first in the index.
  const [a, b, c] = ((await (await request.get('/search-index.json')).json()) as { id: string; categoryName: string }[]).filter((i) => i.categoryName).map((i) => i.id)
  await page.goto(`/so-sanh?ids=${a},${b},${c}`)
  const main = page.locator('main')
  const cols = main.getByTestId('compare-col')
  await expect(cols).toHaveCount(3)
  const table = main.getByTestId('compare-table')
  const scroller = table.locator('..')
  expect(await scroller.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  for (let i = 0; i < 3; i++) {
    const box = (await cols.nth(i).boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
  }
  // Each spec's name is a visible line above its values (the left label column is gone).
  const firstValue = table.locator('tbody td').first()
  const label = table.locator('tbody').first().locator('tr').first()
  await expect(label).toBeVisible()
  expect((await label.boundingBox())!.y).toBeLessThan((await firstValue.boundingBox())!.y)
  await expect(table.locator('tbody th[scope="row"]').first()).toBeHidden()
})

test('so sánh: đặt trước có nút "Đặt trước", hết hàng thì nút tắt "Hết hàng"; mỗi cột có dòng tình trạng', async ({ page, request }) => {
  const ids = ((await (await request.get('/search-index.json')).json()) as { id: string }[]).map((i) => i.id)
  const byStatus: Record<string, string> = {}
  // cart-items.json takes 100 ids at a time.
  for (let i = 0; i < ids.length && Object.keys(byStatus).length < 3; i += 100) {
    const { items } = (await (await request.get(`/cart-items.json?ids=${ids.slice(i, i + 100).join(',')}`)).json()) as { items: { id: string; stockStatus: string }[] }
    for (const it of items) byStatus[it.stockStatus] ??= it.id
  }
  expect(Object.keys(byStatus).sort()).toEqual(['in_stock', 'out_of_stock', 'preorder'])
  await page.goto(`/so-sanh?ids=${byStatus.preorder},${byStatus.out_of_stock},${byStatus.in_stock}`)
  const cols = page.locator('main').getByTestId('compare-col')
  await expect(cols).toHaveCount(3)
  const cases = [
    ['Đặt trước', 'Đặt trước', true],
    ['Hết hàng', 'Hết hàng', false],
    ['Thêm vào giỏ', 'Còn hàng', true],
  ] as const
  for (const [i, [button, stock, enabled]] of cases.entries()) {
    const btn = cols.nth(i).getByRole('button', { name: button, exact: true })
    await (enabled ? expect(btn).toBeEnabled() : expect(btn).toBeDisabled())
    await expect(cols.nth(i).locator('[data-stock]')).toHaveText(stock)
  }
})

const featured = (page: Page) => page.locator('#home-featured [data-testid="product-card"]')
const opacityOf = (l: Locator) => l.evaluate((el) => Number(getComputedStyle(el).opacity))

type SearchItem = { id: string; slug: string; name: string; price: number | null; categoryName: string }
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
    // Which featured cards carry a peek depends on the data (warranty + spec rows), not on the order: pick one that does,
    // and require that the section has at least one.
    const withPeek = featured(page).filter({ has: page.locator('[data-peek]', { hasText: /Bảo hành \d+ tháng/ }) })
    expect(await withPeek.count(), 'ít nhất một thẻ nổi bật có thông tin phụ').toBeGreaterThan(0)
    const card = withPeek.first()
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

  for (const reduced of [false, true]) {
    test(`số trên giỏ nảy cả với món đầu tiên, ${reduced ? 'giảm chuyển động: ngay khi bấm (không có ảnh bay)' : 'lúc ảnh bay tới giỏ'}`, async ({ page }) => {
      if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
      // Times (performance.now) of: the click, the end of the flying image, every start of the badge's bump animation.
      await page.addInitScript(() => {
        const w = window as unknown as { __t: { click?: number; land?: number; bumps: number[] } }
        w.__t = { bumps: [] }
        document.addEventListener('click', () => (w.__t.click ??= performance.now()), true)
        const animate = Element.prototype.animate
        Element.prototype.animate = function (this: Element, keyframes, options) {
          const a = animate.call(this, keyframes, options)
          if (this.parentElement === document.body && this.getAttribute('aria-hidden') === 'true') {
            void a.finished.then(() => (w.__t.land = performance.now()))
          }
          return a
        }
        document.addEventListener('animationstart', (e) => {
          if (e.animationName.includes('bump') && (e.target as Element).closest('header')) w.__t.bumps.push(performance.now())
        })
      })
      const card = await galleryCard(page, 'three')
      await page.waitForLoadState('networkidle') // let React hydrate before clicking
      await card.getByRole('button', { name: /^Thêm .* vào giỏ$/ }).click()
      await expect(page.locator('header').getByRole('button', { name: /Giỏ hàng\s*,?\s*1 sản phẩm/ })).toBeVisible()
      const times = () => page.evaluate(() => (window as unknown as { __t: { click?: number; land?: number; bumps: number[] } }).__t)
      await expect.poll(async () => (await times()).bumps.length, { message: 'món đầu tiên cũng nảy' }).toBe(1)
      const t = await times()
      if (reduced) {
        expect(t.land, 'giảm chuyển động: không có ảnh bay').toBeUndefined()
        expect(t.bumps[0] - t.click!).toBeLessThan(300)
      } else {
        // Not at click time (the image is still in the air for 420ms): when it lands.
        expect(t.land).toBeDefined()
        expect(t.bumps[0]).toBeGreaterThanOrEqual(t.land! - 20)
        expect(t.bumps[0] - t.click!).toBeGreaterThan(380)
      }
    })
  }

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

    // "Bỏ hết" from the keyboard: the tray goes away and focus lands on the main content, not on <body>.
    await page.getByRole('button', { name: 'Bỏ hết sản phẩm khỏi khay so sánh' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('compare-tray')).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('#main')).toBeFocused()
    await expect(tick(0)).not.toBeChecked()
  })

  test('trang sản phẩm không có khay so sánh, nên thẻ liên quan cũng không có ô "So sánh"', async ({ page }) => {
    // Related cards are the product's category siblings: take a product whose category has another published product.
    const items = await searchItems(page)
    const perCategory = new Map<string, number>()
    for (const i of items) perCategory.set(i.categoryName, (perCategory.get(i.categoryName) ?? 0) + 1)
    const a = items.find((i) => i.categoryName && (perCategory.get(i.categoryName) ?? 0) >= 2)
    expect(a, 'có danh mục với ít nhất 2 sản phẩm').toBeTruthy()
    await page.goto(`/san-pham/${a!.slug}`)
    await expect(page.locator('main [data-testid="product-card"]').first()).toBeVisible()
    await expect(page.locator('main').getByRole('checkbox', { name: /^So sánh/ })).toHaveCount(0)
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
    expect(first).toMatch(/e2e-gallery-1-/)
    const box = (await card.locator('[data-media]').boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width / 6, y)
    await expect(img).toHaveAttribute('src', first)
    await page.mouse.move(box.x + (box.width * 5) / 6, y, { steps: 5 })
    await expect(img).toHaveAttribute('src', /e2e-gallery-3-/)
    await page.mouse.move(2, 2)
    await expect(img).toHaveAttribute('src', first)
  })

  test('khay so sánh: id hỏng bị bỏ khỏi danh sách đã lưu, tối đa 3, khay không che chân trang', async ({ page }) => {
    const [a, b, c, d] = (await searchItems(page)).map((i) => i.id)
    // A hand-edited id and an id no product has (unpublished or deleted) are dropped; then the cap of 3 applies.
    await page.addInitScript((v) => {
      if (!sessionStorage.getItem('seeded')) window.localStorage.setItem('qk-compare', v)
      sessionStorage.setItem('seeded', '1')
    }, JSON.stringify([a, 'x&y', b, '999999999', c, d]))
    await page.goto('/')
    const go = page.getByRole('link', { name: 'So sánh (3)' })
    await expect(go).toBeVisible()
    await expect(go).toHaveAttribute('href', `/so-sanh?ids=${a},${b},${c}`)
    await expect.poll(() => page.evaluate(() => window.localStorage.getItem('qk-compare'))).toBe(JSON.stringify([a, b, c, d]))
    // Only real products fill the slots: three names, no blank one.
    const names = page.getByTestId('compare-tray').locator('li:not([data-empty])')
    await expect(names).toHaveCount(3)
    for (const n of await names.allInnerTexts()) expect(n.trim()).not.toBe('')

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

test.describe('trang chủ phần dưới, 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  /** Every text the "Tổng cả bộ" amount shows, recorded from the moment this is called. */
  const recordTotals = (total: Locator) =>
    total.evaluate((el) => {
      const seen: string[] = []
      Object.assign(window, { __totals: seen })
      new MutationObserver(() => seen.push(el.textContent ?? '')).observe(el, { subtree: true, childList: true, characterData: true })
    })
  const totalsSeen = (page: Page) => page.evaluate(() => (window as unknown as { __totals: string[] }).__totals)

  /** Number of a "1.234.000₫" amount. */
  const amount = (t: string) => Number(t.replace(/\D/g, ''))
  /** The case photo of a tier (e2e-prepare gives the 10 and 20 million PCs one each) and its current opacity. */
  const casePhoto = (build: Locator, tier: number) => build.locator(`img[src*="e2e-gallery-pc-${tier}-"]`)
  const opacity = (l: Locator) => l.evaluate((el) => Number(getComputedStyle(el).opacity))
  /** Opacities of the 20 and 10 million photos on every frame for 2s from now (long enough for a slow click). */
  const recordFade = (page: Page) =>
    page.evaluate(() => {
      const [a, b] = ['20', '10'].map((t) => document.querySelector(`#home-prebuilt img[src*="e2e-gallery-pc-${t}-"]`)!)
      const frames: [number, number][] = []
      Object.assign(window, { __fade: frames })
      const t0 = performance.now()
      const tick = () => {
        frames.push([Number(getComputedStyle(a).opacity), Number(getComputedStyle(b).opacity)])
        if (performance.now() - t0 < 2000) requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })
  const fadeSeen = (page: Page) => page.evaluate(() => (window as unknown as { __fade: [number, number][] }).__fade)

  for (const reduced of [false, true]) {
    test(`build picker: chọn 10 triệu đổi ảnh case, tên cấu hình và tổng tiền${reduced ? ' (giảm chuyển động: nhảy thẳng tới cuối)' : ' (ảnh mờ chéo, tổng chạy số)'}`, async ({ page }) => {
      if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.waitForLoadState('networkidle') // let React hydrate before clicking
      const build = page.locator('#home-prebuilt')
      await expect(build.getByRole('heading', { level: 2, name: 'Build PC theo ngân sách' })).toBeVisible()
      // Third of the four options by default; its case photo is the one showing.
      await expect(build.getByRole('radio', { name: '20 triệu' })).toBeChecked()
      expect(await opacity(casePhoto(build, 20))).toBe(1)
      expect(await opacity(casePhoto(build, 10))).toBe(0)
      await expect(build.getByRole('link', { name: 'Tự chọn từng linh kiện' })).toHaveAttribute('href', '/build-pc')
      const name = build.locator('[data-build-name]')
      const total = build.locator('[data-build-total]')
      const [name0, total0] = [await name.innerText(), await total.innerText()]
      expect(total0).toMatch(/^[\d.]+₫$/)

      await recordTotals(total)
      await recordFade(page)
      await build.getByRole('radio', { name: '10 triệu' }).check()
      await expect(name).not.toHaveText(name0)
      // The amount settles on the chosen PC's own price.
      const chosen = (await name.innerText()).trim()
      const pc = (await searchItems(page)).find((i) => i.name === chosen)
      expect(pc?.price, 'cấu hình 10 triệu có trong search-index').toEqual(expect.any(Number))
      const end = formatVnd(pc!.price!)
      await expect(total).toHaveText(end)
      expect(end).not.toBe(total0)
      await expect(build.getByRole('link', { name: 'Xem chi tiết cấu hình' })).toHaveAttribute('href', `/san-pham/${pc!.slug}`)
      // The new case photo is the one showing now, the old one is gone.
      await expect.poll(() => opacity(casePhoto(build, 10))).toBe(1)
      await expect.poll(() => opacity(casePhoto(build, 20))).toBe(0)

      const seen = await totalsSeen(page)
      const halfway = (await fadeSeen(page)).some(([from, to]) => from > 0.05 && from < 0.95 && to > 0.05 && to < 0.95)
      if (reduced) {
        expect(seen).toEqual([end])
        expect(halfway, 'không có khung hình nào hai ảnh cùng hiện một phần').toBe(false)
      } else {
        // Counted through at least one rounded amount (whole thousands) between the old and the new price.
        expect(seen.some((t) => amount(t) < amount(total0) && amount(t) > amount(end))).toBe(true)
        for (const t of seen) expect(t).toMatch(/^[\d.]+\.000₫$/)
        // Crossfade: on some frame both photos were partly visible.
        expect(halfway, 'có khung hình hai ảnh cùng hiện một phần').toBe(true)
      }
    })
  }

  test('build picker: phím mũi tên đổi mức; mức không có ảnh giữ khung và icon', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const build = page.locator('#home-prebuilt')
    const name = build.locator('[data-build-name]')
    const stage = name.locator('..')
    const name20 = await name.innerText()
    await build.getByRole('radio', { name: '20 triệu' }).focus()
    await page.keyboard.press('ArrowRight')
    const r30 = build.getByRole('radio', { name: '30 triệu' })
    await expect(r30).toBeChecked()
    await expect(r30).toBeFocused()
    expect(await r30.evaluate((el) => getComputedStyle(el.nextElementSibling!).outlineStyle)).toBe('solid')
    await expect(name).not.toHaveText(name20)
    // The 30 million PC has no photo: every photo fades out, the stage keeps its size and shows the icon.
    await expect.poll(() => opacity(casePhoto(build, 20))).toBe(0)
    await expect.poll(() => stage.locator('svg').evaluate((svg) => Number(getComputedStyle(svg.parentElement!).opacity))).toBe(1)
    expect((await stage.boundingBox())!.height).toBeGreaterThan(300)
    await page.keyboard.press('ArrowLeft')
    await expect(build.getByRole('radio', { name: '20 triệu' })).toBeChecked()
    await expect(name).toHaveText(name20)
    await expect.poll(() => opacity(casePhoto(build, 20))).toBe(1)
  })

  const riseState = (cards: Locator) => cards.evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))

  test('dải Gaming: thẻ ẩn khi dải còn dưới màn hình, cuộn tới thì trồi lên lần lượt', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const band = page.locator('#home-gaming')
    const cards = band.locator('[data-rise]')
    await expect(cards).toHaveCount(4)
    await expect(band).toHaveAttribute('data-moment', 'armed')
    expect(await riseState(cards)).toEqual(['0', '0', '0', '0'])
    await band.scrollIntoViewIfNeeded()
    await expect(band).toHaveAttribute('data-moment', 'done')
    // 80ms apart, 600ms each.
    expect(await cards.evaluateAll((els) => els.map((e) => getComputedStyle(e).animationDelay))).toEqual(['0s', '0.08s', '0.16s', '0.24s'])
    expect(await cards.first().evaluate((e) => getComputedStyle(e).animationDuration)).toBe('0.6s')
    await expect.poll(() => riseState(cards)).toEqual(['1', '1', '1', '1'])
  })

  test('dải Gaming: giảm chuyển động thì thẻ hiện ngay, không chờ cuộn', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const band = page.locator('#home-gaming')
    const cards = band.locator('[data-rise]')
    await expect(cards).toHaveCount(4)
    await expect(band).toHaveAttribute('data-moment', 'idle')
    expect(await riseState(cards)).toEqual(['1', '1', '1', '1'])
    expect(await cards.first().evaluate((e) => getComputedStyle(e).animationName)).toBe('none')
  })

  test('đã xem: vào 2 trang sản phẩm rồi về trang chủ, mới xem trước', async ({ page }) => {
    const [a, b] = await searchItems(page)
    for (const it of [a, b]) {
      await page.goto(`/san-pham/${it.slug}`)
      await expect.poll(() => page.evaluate(() => window.localStorage.getItem('qk-recent'))).toContain(`"${it.id}"`)
    }
    await page.goto('/')
    const recent = page.locator('#home-recent')
    await expect(recent.getByRole('heading', { level: 2, name: 'Bạn vừa xem' })).toBeVisible()
    const links = recent.locator('a[href^="/san-pham/"]')
    await expect(links).toHaveCount(2)
    await expect(links.nth(0)).toHaveAttribute('href', `/san-pham/${b.slug}`)
    await expect(links.nth(1)).toHaveAttribute('href', `/san-pham/${a.slug}`)
    const order = await page.locator('main section[id^="home-"]').evaluateAll((els) => els.map((e) => e.id))
    expect(order.slice(order.indexOf('home-gaming'))).toEqual(['home-gaming', 'home-brands', 'home-recent', 'home-people', 'home-store', 'home-posts'])

    // From the keyboard: the section goes away and focus moves to the heading of the section that takes its place.
    await recent.getByRole('button', { name: 'Xóa danh sách' }).focus()
    await page.keyboard.press('Enter')
    await expect(page.locator('#home-recent')).toHaveCount(0)
    expect(await page.evaluate(() => window.localStorage.getItem('qk-recent'))).toBe('[]')
    await expect(page.locator('#home-people h2')).toBeFocused()
  })

  test('đã xem: id không còn sản phẩm bị bỏ khỏi danh sách đã lưu, không thành ô trống', async ({ page }) => {
    const [a, b] = await searchItems(page)
    await page.addInitScript((v) => {
      if (!sessionStorage.getItem('seeded')) window.localStorage.setItem('qk-recent', v)
      sessionStorage.setItem('seeded', '1')
    }, JSON.stringify([a.id, '999999999', b.id]))
    await page.goto('/')
    const links = page.locator('#home-recent a[href^="/san-pham/"]')
    await expect(links).toHaveCount(2)
    await expect.poll(() => page.evaluate(() => window.localStorage.getItem('qk-recent'))).toBe(JSON.stringify([a.id, b.id]))
  })

  test('đã xem: localStorage bị chặn thì trang sản phẩm và trang chủ vẫn chạy, không có khu', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('blocked', 'SecurityError')
        },
      })
    })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const [a] = await searchItems(page)
    await page.goto(`/san-pham/${a.slug}`)
    await page.waitForLoadState('networkidle')
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('#home-brands')).toBeVisible()
    await expect(page.locator('#home-recent')).toHaveCount(0)
    expect(errors).toEqual([])
  })
})
