import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const H1 = 'Laptop, PC và linh kiện, giao và lắp đặt tận nơi trong nội thành Đà Nẵng'

test('trang chủ có đúng một h1 chứa "Đà Nẵng"', async ({ page }) => {
  await page.goto('/')
  const h1 = page.locator('h1')
  await expect(h1).toHaveCount(1)
  await expect(h1).toHaveText(H1)
})

test('trang chủ có đủ 8 khu và khu Gaming là nền tối cục bộ', async ({ page }) => {
  await page.goto('/')
  for (const id of ['home-hero', 'home-categories', 'home-featured', 'home-prebuilt', 'home-gaming', 'home-people', 'home-store', 'home-posts']) {
    await expect(page.locator(`#${id}`)).toHaveCount(1)
  }
  await expect(page.locator('#home-gaming')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('#home-categories a')).toHaveCount(6)
  await expect(page.locator('#home-featured [data-testid=product-card]')).toHaveCount(8)
  await expect(page.locator('#home-gaming [data-testid=product-card]')).toHaveCount(4)
  await expect(page.locator('#home-posts a[href^="/tu-van/"]')).toHaveCount(3)
})

test('ở 1440x900 hero nằm trọn trong màn hình đầu', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.waitForTimeout(600) // entrance animation (400ms) finished
  const box = await page.locator('#home-hero').boundingBox()
  expect(box).not.toBeNull()
  expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.y + box!.height).toBeLessThanOrEqual(900)
})

test('ô tìm kiếm ở hero mở popover tìm kiếm với chữ đã gõ', async ({ page }) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const field = page.locator('#home-hero').getByRole('searchbox').or(page.locator('#home-hero input[type=search]'))
  await field.first().fill('logitech')
  await field.first().press('Enter')
  const dialog = page.getByRole('dialog', { name: /Tìm kiếm/ })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('combobox')).toHaveValue('logitech')
})

test('/build-pc: 4 thẻ PC dựng sẵn, gửi form ngân sách 15000000 thì có nút Zalo và 1 inquiry', async ({ page, request }) => {
  await page.goto('/build-pc')
  await page.waitForLoadState('networkidle')
  await expect(page.getByTestId('prebuilt-card')).toHaveCount(4)
  await page.getByLabel('Họ và tên').fill('Trần Thị B')
  await page.getByLabel('Số điện thoại').fill('0905 111 222')
  await page.getByLabel(/Ngân sách/).fill('15000000')
  await page.getByLabel(/Nhu cầu/).fill('Chơi game và làm đồ họa')
  await page.getByRole('button', { name: 'Gửi yêu cầu' }).click()
  const zalo = page.getByRole('button', { name: /Zalo/ }).last()
  await expect(page.getByRole('status').filter({ hasText: 'Đã nhận yêu cầu' })).toBeVisible({ timeout: 20_000 })
  await expect(zalo).toBeVisible()

  const login = await request.post('/api/users/login', { data: ADMIN })
  const token = (await login.json()).token as string
  const res = await request.get('/api/inquiries?where[type][equals]=build&limit=10', { headers: { Authorization: `JWT ${token}` } })
  const body = await res.json()
  expect(body.totalDocs).toBe(1)
  expect(body.docs[0]).toMatchObject({ budget: 15000000, customerName: 'Trần Thị B', phone: '0905111222' })
})

test('/build-pc: SĐT sai hiện lỗi dưới ô và không gửi', async ({ page }) => {
  await page.goto('/build-pc')
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Họ và tên').fill('Trần Thị B')
  await page.getByLabel('Số điện thoại').fill('123')
  await page.getByLabel(/Ngân sách/).fill('15000000')
  await page.getByRole('button', { name: 'Gửi yêu cầu' }).click()
  await expect(page.getByText(/Số điện thoại chưa đúng/)).toBeVisible()
})

test('trang danh mục: nút "Yêu cầu báo giá sỉ" mở hộp thoại và gửi được', async ({ page, request }) => {
  await page.goto('/laptop')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Yêu cầu báo giá sỉ' }).click()
  const dialog = page.getByRole('dialog', { name: 'Yêu cầu báo giá sỉ' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Họ và tên').fill('Lê Văn C')
  await dialog.getByLabel('Số điện thoại').fill('0905 333 444')
  await dialog.getByLabel(/Sản phẩm/).fill('10 laptop văn phòng')
  await dialog.getByRole('button', { name: 'Gửi yêu cầu' }).click()
  await expect(dialog.getByText('Đã nhận yêu cầu')).toBeVisible({ timeout: 20_000 })
  const login = await request.post('/api/users/login', { data: ADMIN })
  const token = (await login.json()).token as string
  const res = await request.get('/api/inquiries?where[type][equals]=quote&limit=10', { headers: { Authorization: `JWT ${token}` } })
  expect((await res.json()).totalDocs).toBe(1)
})

test('/sitemap.xml chứa /san-pham/, danh mục, bài viết và chính sách', async ({ request }) => {
  const res = await request.get('/sitemap.xml')
  expect(res.status()).toBe(200)
  const xml = await res.text()
  expect(xml).toContain('/san-pham/')
  expect(xml).toContain('/laptop</loc>')
  expect(xml).toContain('/tu-van/')
  expect(xml).toContain('/chinh-sach/bao-hanh')
  expect(xml).toContain('/build-pc')
})

test('/robots.txt chặn các đường dẫn riêng tư và trỏ tới sitemap', async ({ request }) => {
  const txt = await (await request.get('/robots.txt')).text()
  for (const p of ['/admin', '/nhanh', '/api', '/dat-hang', '/gio-hang', '/tra-don', '/tim-kiem']) expect(txt).toContain(`Disallow: ${p}`)
  expect(txt).toMatch(/Sitemap: .*\/sitemap\.xml/)
})

test('trang chính sách bảo hành trả 200, slug lạ trả 404', async ({ request }) => {
  expect((await request.get('/chinh-sach/bao-hanh')).status()).toBe(200)
  // Production (cacheComponents): slugs outside generateStaticParams answer 200 and stream the not-found UI with a
  // noindex tag (next dev answers 404). Accept both, but require the not-found marker so a real page can't slip through.
  for (const url of ['/chinh-sach/khong-co', '/tu-van/khong-co']) {
    const res = await request.get(url)
    const html = await res.text()
    expect([200, 404]).toContain(res.status())
    expect(html).toContain('NEXT_HTTP_ERROR_FALLBACK;404')
    expect(html).toMatch(/<meta name="robots" content="noindex"/)
  }
})

test('Góc tư vấn: danh sách và bài viết', async ({ page }) => {
  await page.goto('/tu-van')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const first = page.locator('a[href^="/tu-van/"]').first()
  await first.click()
  await expect(page).toHaveURL(/\/tu-van\/.+/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('/gioi-thieu trả 200 và có h1', async ({ page }) => {
  const res = await page.goto('/gioi-thieu')
  expect(res?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
})

for (const width of [1440, 390]) {
  test(`axe: trang chủ không lỗi serious/critical ở ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))
    const results = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}

for (const path of ['/build-pc', '/tu-van', '/gioi-thieu', '/chinh-sach/bao-hanh']) {
  test(`axe: ${path} không lỗi serious/critical`, async ({ page }) => {
    await page.goto(path)
    const results = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}

test('khu dịch vụ trang chủ chỉ nêu 3 cam kết có căn cứ (R22)', async ({ page }) => {
  await page.goto('/')
  const section = page.locator('#home-people')
  for (const t of ['Giao và lắp đặt tận nơi trong nội thành Đà Nẵng', 'Tư vấn trực tiếp qua Zalo', 'Thanh toán khi nhận hàng hoặc chuyển khoản']) {
    await expect(section.getByRole('heading', { level: 3, name: t })).toBeVisible()
  }
  await expect(section.getByRole('heading', { level: 3 })).toHaveCount(3)
  const text = await section.innerText()
  expect(text).not.toContain('Bảo hành tại cửa hàng')
  expect(text.toLowerCase()).not.toContain('sửa chữa')
  expect(text).not.toContain('tổng đài')
  expect(await page.locator('main').innerText()).not.toContain('sẽ lên cấu hình')
})
