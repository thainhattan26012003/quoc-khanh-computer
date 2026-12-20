import { expect, test, type Page } from '@playwright/test'

// Vỏ quản trị (T1): chỉ nền sáng dù máy đặt nền tối, chữ tiếng Việt, logo cửa hàng, chữ IBM Plex Sans.
test('trang đăng nhập sáng màu và tiếng Việt', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/admin/login')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible()
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).not.toBe('rgb(20, 20, 20)')
  // Nền trang là --c-canvas (#f6f7f9), không phải xám tối của Payload.
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor),
  ).toBe('rgb(246, 247, 249)')
  await expect(page.getByRole('img', { name: 'Quốc Khánh Computer' })).toBeVisible()
})

test('chữ dùng IBM Plex Sans', async ({ page }) => {
  await page.goto('/admin/login')
  // Form đăng nhập (và provider đặt biến chữ) dựng xong khoảng 200ms sau sự kiện load: đợi nó trước khi đo.
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible()
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(
    /IBM Plex Sans/,
  )
})

// Khung quản trị (T3): view riêng, menu trái, huy hiệu.
const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }

async function adminLogin(page: Page) {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
}

const STAFF_URLS = [
  '/admin',
  '/admin/kho/phieu',
  '/admin/kho/phieu/moi?type=purchase',
  '/admin/kho/phieu/1',
  '/admin/kho/ton-kho',
  '/admin/kho/so-kho',
  '/admin/bao-cao',
  '/admin/excel',
  '/admin/tao-don',
]

test('chưa đăng nhập mở màn hình quản trị thì về trang đăng nhập', async ({ page }) => {
  for (const url of STAFF_URLS) {
    await page.goto(url)
    await expect(page, url).toHaveURL(/\/admin\/login/)
  }
  // Endpoint JSON của quản trị: 401, không lộ số.
  const res = await page.request.get('/api/staff/todo')
  expect(res.status()).toBe(401)
})

const NAV_GROUPS = ['Bán hàng', 'Kho', 'Báo cáo', 'Hàng hóa', 'Nội dung', 'Hệ thống']
const NAV_ITEMS = [
  'Tổng quan',
  'Đơn hàng',
  'Tạo đơn nhanh',
  'Yêu cầu tư vấn',
  'Phiếu kho',
  'Tồn kho',
  'Sổ kho',
  'Nhà cung cấp',
  'Báo cáo kho và lãi gộp',
  'Nhập / xuất Excel',
  'Sản phẩm',
  'Danh mục',
  'Hãng',
  'Ảnh',
  'Bài viết',
  'Trang',
  'Cài đặt cửa hàng',
  'Người dùng',
  'Nhật ký sửa đổi',
]

test('menu trái: đủ nhóm và mục, mục đang mở, huy hiệu phiếu nháp', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  // Có ít nhất một phiếu nháp để huy hiệu hiện.
  const product = (await (await page.request.get('/api/products?limit=1&depth=0')).json()).docs[0]
  const draft = await page.request.post('/api/inventory-vouchers', {
    data: { type: 'opening', lines: [{ product: product.id, qty: 1, unitCost: 1000 }] },
  })
  expect(draft.ok(), await draft.text()).toBe(true)

  await page.goto('/admin/kho/phieu')
  const nav = page.getByRole('navigation', { name: 'Quản trị' })
  await expect(nav).toBeVisible()
  for (const g of NAV_GROUPS)
    await expect(nav.getByRole('heading', { name: g, exact: true })).toBeVisible()
  // 7 nhóm: Tổng quan đứng riêng ở đầu + 6 nhóm có tên.
  await expect(nav.getByRole('list')).toHaveCount(7)
  for (const name of NAV_ITEMS)
    await expect(nav.getByRole('link', { name: new RegExp(`^${name}(,|$)`) })).toBeVisible()
  // request-logs không ai được đọc: mục "Nhật ký truy cập" ẩn.
  await expect(nav.getByRole('link', { name: 'Nhật ký truy cập' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Xem trang khách/ })).toHaveAttribute(
    'target',
    '_blank',
  )
  await expect(page.getByRole('link', { name: 'Đăng xuất' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Tìm mã hàng, số phiếu, mã đơn/ })).toBeVisible()

  const vouchers = nav.getByRole('link', { name: /^Phiếu kho/ })
  await expect(vouchers).toHaveAttribute('aria-current', 'page')
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1)
  const todo = await (await page.request.get('/api/staff/todo')).json()
  expect(todo.draftVouchers).toBeGreaterThan(0)
  await expect(vouchers.getByTestId('nav-badge')).toHaveText(
    todo.draftVouchers.toLocaleString('vi-VN'),
  )
  await expect(vouchers).toHaveAccessibleName(`Phiếu kho, ${todo.draftVouchers} phiếu nháp`)

  // Màn hình tạm có khung quản trị và tiêu đề.
  await expect(page.getByRole('heading', { level: 1, name: 'Phiếu kho' })).toBeVisible()
  await page.goto('/admin/kho/phieu/moi?type=purchase')
  await expect(vouchers).toHaveAttribute('aria-current', 'page')
  await page.goto('/admin')
  await expect(nav.getByRole('link', { name: 'Tổng quan' })).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan' })).toBeVisible()
})

test('điện thoại 390px: mở menu bằng nút, bấm một mục thì menu đóng', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await adminLogin(page)
  const nav = page.getByRole('navigation', { name: 'Quản trị' })
  await expect(nav).toBeHidden()
  await page
    .getByRole('button', { name: /mở menu/i })
    .filter({ visible: true })
    .click()
  await expect(nav).toBeVisible()
  await nav.getByRole('link', { name: /^Tồn kho/ }).click()
  await expect(page).toHaveURL(/\/admin\/kho\/ton-kho$/)
  await expect(nav).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'Tồn kho' })).toBeVisible()
  // Trang không cuộn ngang.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
