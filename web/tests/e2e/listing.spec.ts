import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// `:visible` skips the hidden copy React keeps in the DOM while a streamed Suspense boundary swaps in.
const cards = (page: import('@playwright/test').Page) => page.locator('[data-testid="product-card"]:visible')

test('lọc hãng ASUS cập nhật URL và mọi thẻ đều là ASUS', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/laptop')
  await expect(cards(page).first()).toBeVisible({ timeout: 30_000 })
  const before = await cards(page).count()
  await page.getByRole('checkbox', { name: /^ASUS/ }).check()
  await expect(page).toHaveURL(/[?&]brand=asus(&|$)/)
  await expect(async () => {
    const names = await cards(page).locator('[data-testid="product-name"]').allTextContents()
    expect(names.length).toBeGreaterThan(0)
    expect(names.length).toBeLessThan(before)
    for (const nm of names) expect(nm).toMatch(/asus|vivobook|rog|tuf|zephyrus|expertbook|zenbook/i)
  }).toPass()
  // Brand attribute on every card is the reliable check.
  const brands = await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-brand')))
  expect(new Set(brands)).toEqual(new Set(['asus']))
})

test('đổi bộ lọc không nhảy trang; rời trang rồi back giữ bộ lọc và vị trí cuộn', async ({ page }) => {
  // Filter changes are history entries (R17); here Back is used after leaving for a product page.
  // The sidebar is sticky, so clicking it needs no scroll-into-view; "chỉ còn hàng" keeps the list long.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/laptop')
  await expect(cards(page).first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 400))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
  await page.getByRole('checkbox', { name: 'Chỉ còn hàng' }).check()
  await expect(page).toHaveURL(/stock=1/)
  await expect(page.getByRole('list', { name: 'Bộ lọc đang chọn' })).toBeVisible()
  // scroll: false, so the page does not jump to the top
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
  const y = await page.evaluate(() => window.scrollY)
  const firstPrice = await cards(page).first().getAttribute('data-price')
  await cards(page).nth(5).getByRole('link').first().click()
  // First visit compiles the product route in `next dev`, which can exceed the default 5s.
  await expect(page).toHaveURL(/\/san-pham\//, { timeout: 30_000 })
  await page.goBack()
  await expect(page).toHaveURL(/stock=1/)
  await expect(cards(page).first()).toHaveAttribute('data-price', firstPrice!)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 80)
})

test('Back đi ngược qua từng trạng thái lọc rồi về danh sách đầy đủ', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/laptop')
  await expect(cards(page).first()).toBeVisible()
  const full = await cards(page).count()
  await page.getByRole('checkbox', { name: /^ASUS/ }).check()
  await expect(page).toHaveURL(/brand=asus$/)
  await page.getByRole('combobox', { name: 'Sắp xếp' }).selectOption('price_asc')
  await expect(page).toHaveURL(/brand=asus&sort=price_asc$/)
  await page.goBack()
  await expect(page).toHaveURL(/brand=asus$/)
  await expect(page.getByRole('combobox', { name: 'Sắp xếp' })).toHaveValue('best')
  await page.goBack()
  await expect(page).toHaveURL(/\/laptop$/)
  await expect(page.getByRole('checkbox', { name: /^ASUS/ })).not.toBeChecked()
  await expect(cards(page)).toHaveCount(full)
})

test('?price & sort=price_asc: giá tăng dần, Liên hệ nằm cuối', async ({ page }) => {
  await page.goto('/laptop?price=10000000-20000000&sort=price_asc')
  await expect(cards(page).first()).toBeVisible()
  const prices = await cards(page).evaluateAll((els) => els.map((e) => e.getAttribute('data-price')))
  expect(prices.length).toBeGreaterThan(1)
  const nums = prices.filter((x) => x !== 'null').map(Number)
  for (const v of nums) {
    expect(v).toBeGreaterThanOrEqual(10_000_000)
    expect(v).toBeLessThanOrEqual(20_000_000)
  }
  expect([...nums].sort((a, b) => a - b)).toEqual(nums)
  const firstNull = prices.indexOf('null')
  if (firstNull >= 0) expect(prices.slice(firstNull).every((x) => x === 'null')).toBe(true)
  await expect(page.getByRole('combobox', { name: 'Sắp xếp' })).toHaveValue('price_asc')
})

test('liên hệ báo giá hiện ở thẻ không có giá', async ({ page }) => {
  await page.goto('/laptop?sort=price_asc&page=1&brand=asus')
  await expect(page.getByText('Liên hệ báo giá').first()).toBeVisible()
})

test('bộ lọc không có kết quả hiện Xóa bớt bộ lọc và Zalo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/laptop?brand=khong-co-hang-nay')
  // Scoped to #main: while the listing streams in, React's hidden staging copy outside #main holds the same text.
  await expect(page.locator('#main').getByText('Không có sản phẩm phù hợp')).toBeVisible()
  await expect(page.locator('#main').getByRole('button', { name: 'Hỏi Khánh qua Zalo' })).toBeVisible()
  await page.getByRole('button', { name: 'Xóa bớt bộ lọc' }).click()
  await expect(page).not.toHaveURL(/price=/)
  await expect(cards(page).first()).toBeVisible()
})

test('mobile 390: nút Lọc mở dialog aria-modal, Esc đóng và trả focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/laptop')
  await expect(cards(page).first()).toBeVisible()
  const btn = page.getByRole('button', { name: /^Lọc/ })
  await btn.click()
  const dlg = page.getByRole('dialog', { name: 'Bộ lọc' })
  await expect(dlg).toBeVisible()
  await expect(dlg).toHaveAttribute('aria-modal', 'true')
  await expect(dlg.getByRole('button', { name: /^Xem \d+ sản phẩm$/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dlg).toBeHidden()
  await expect(btn).toBeFocused()
})

test('mobile: chọn hãng trong sheet cập nhật nhãn Xem N sản phẩm', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/laptop')
  await page.getByRole('button', { name: /^Lọc/ }).click()
  const dlg = page.getByRole('dialog', { name: 'Bộ lọc' })
  const label = async () => (await dlg.getByRole('button', { name: /^Xem \d+ sản phẩm$/ }).textContent())!
  const all = await label()
  await dlg.getByRole('checkbox', { name: /^ASUS/ }).check()
  await expect.poll(label).not.toBe(all)
  await dlg.getByRole('button', { name: /^Xem \d+ sản phẩm$/ }).click()
  await expect(dlg).toBeHidden()
  await expect(page).toHaveURL(/brand=asus/)
})

test('danh mục gaming (tối) đặt html[data-theme=dark], danh mục sáng thì không', async ({ page }) => {
  await page.goto('/pc/pc-gaming')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.goto('/laptop')
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark')
})

test('tải cứng danh mục tối: data-theme=dark đã có trước khi kết quả stream về', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      ;(window as unknown as { __themeAtDcl: string | undefined }).__themeAtDcl = document.documentElement.dataset.theme
    })
  })
  await page.goto('/pc/pc-gaming', { waitUntil: 'domcontentloaded' })
  expect(await page.evaluate(() => (window as unknown as { __themeAtDcl?: string }).__themeAtDcl)).toBe('dark')
})

test('theme tối được gỡ khi điều hướng client sang danh mục sáng', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/pc/pc-gaming')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('link', { name: 'Trang chủ' }).first().click()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark')
})

test('trang lọc/phân trang và trang sản phẩm có canonical về URL gốc', async ({ page, request }) => {
  await page.goto('/laptop/laptop-gaming?brand=asus&sort=price_asc&page=2')
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/laptop\/laptop-gaming$/)
  const items = (await (await request.get('/search-index.json')).json()) as { slug: string }[]
  await page.goto(`/san-pham/${items[0].slug}?utm_source=zalo`)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`/san-pham/${items[0].slug}$`))
})

test('URL không khớp cây danh mục là trang 404 (noindex, không có danh sách)', async ({ page }) => {
  // src/proxy.ts answers the 404 before rendering; the page itself still renders the not-found UI with noindex.
  for (const url of ['/khong-co-danh-muc', '/laptop-gaming', '/pc/laptop-gaming']) {
    const res = await page.goto(url)
    expect(res?.status(), url).toBe(404)
    // The streamed not-found metadata can leave a second identical tag in the DOM; at least one is what matters.
    await expect.poll(() => page.locator('meta[name="robots"][content*="noindex"]').count()).toBeGreaterThan(0)
    await expect(page.locator('[data-testid="product-card"]')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1, name: /Laptop gaming|Laptop/ })).toHaveCount(0)
  }
})

test('danh mục cha liệt kê cả con và chỉ có lọc hãng/giá/kho; lá có thêm lọc thuộc tính', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/laptop')
  const side = page.getByRole('complementary', { name: 'Bộ lọc' })
  await expect(side.getByRole('group', { name: 'Hãng' })).toBeVisible()
  await expect(side.getByRole('group', { name: 'Giá' })).toBeVisible()
  await expect(side.getByRole('group', { name: 'RAM' })).toHaveCount(0)
  await page.goto('/laptop/laptop-gaming')
  await expect(page.getByRole('complementary', { name: 'Bộ lọc' }).getByRole('group', { name: 'RAM' })).toBeVisible()
})

test('phân trang là liên kết thật; breadcrumb đúng; tiêu đề trang', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/laptop/laptop-gaming')
  await expect(page).toHaveTitle('Laptop gaming | Quốc Khánh Computer')
  const crumbs = page.getByRole('navigation', { name: 'Đường dẫn' })
  await expect(crumbs).toContainText('Trang chủ')
  await expect(crumbs.getByRole('link', { name: 'Laptop', exact: true })).toHaveAttribute('href', '/laptop')
  await page.goto('/laptop')
  const next = page.getByRole('navigation', { name: 'Phân trang' }).getByRole('link', { name: 'Trang 2', exact: true })
  await expect(next).toHaveAttribute('href', '/laptop?page=2')
  await next.click()
  await expect(page).toHaveURL(/page=2/)
  await expect(cards(page).first()).toBeVisible()
})

test('thêm vào giỏ từ thẻ hiện toast Đã thêm', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/laptop')
  const first = cards(page).first()
  await first.getByRole('button', { name: /^Thêm .* vào giỏ$/ }).click()
  await expect(page.getByText(/^Đã thêm /)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Xem giỏ' }).or(page.getByRole('button', { name: 'Xem giỏ' }))).toBeVisible()
})

test('nút thêm vào giỏ cao >= 44px, thẻ liên kết tới /san-pham/', async ({ page }) => {
  await page.goto('/laptop')
  const first = cards(page).first()
  const box = await first.getByRole('button', { name: /^Thêm .* vào giỏ$/ }).boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(44)
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await expect(first.getByRole('link').first()).toHaveAttribute('href', /^\/san-pham\//)
})

for (const width of [390, 1440]) {
  test(`danh mục không tràn ngang ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/laptop')
    await expect(cards(page).first()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}

for (const [width, path] of [
  [390, '/laptop'],
  [1440, '/laptop'],
  [1440, '/pc/pc-gaming'],
] as const) {
  test(`axe: không lỗi serious/critical ở ${path} ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(path)
    await expect(cards(page).first()).toBeVisible()
    const results = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}
