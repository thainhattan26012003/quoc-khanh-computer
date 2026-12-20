import { expect, test, type Page } from '@playwright/test'

// Bảng lệnh Ctrl+K (T14): mở tức thì, tiêu điểm ở ô tìm, sản phẩm tìm tại chỗ, lệnh đi tới màn hình, Esc trả tiêu điểm.
const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
// Ảnh chụp cho người duyệt: E2E_SHOTS=1 thì lưu vào docs/mock/quan-tri/shots.
const SHOTS = process.env.E2E_SHOTS === '1'
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `../docs/mock/quan-tri/shots/t14-${name}.png` })
}

async function adminLogin(page: Page) {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
}

const palette = (page: Page) => page.getByRole('dialog', { name: 'Bảng lệnh' })
const paletteInput = (page: Page) => palette(page).getByRole('combobox')
const options = (page: Page) => palette(page).getByRole('option')

test('chưa đăng nhập: tìm toàn cục trả 401, không lộ gì', async ({ page }) => {
  const res = await page.request.get('/api/staff/search?q=NM')
  expect(res.status()).toBe(401)
  expect(await res.json()).toEqual({ error: 'unauthorized' })
})

test('chưa đăng nhập: Ctrl+K và / không mở bảng lệnh ở trang đăng nhập', async ({ page }) => {
  await page.goto('/admin/login')
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible()
  await page.locator('body').click({ position: { x: 10, y: 10 } })
  await page.keyboard.press('Control+k')
  await page.keyboard.press('/')
  // Đợi một nhịp để chắc không có gì mở muộn.
  await page.waitForTimeout(300)
  await expect(palette(page)).toHaveCount(0)
})

test.describe('bảng lệnh', () => {
  test.beforeEach(async ({ page }) => {
    await adminLogin(page)
  })

  test('Ctrl+K mở, gõ SKU ra sản phẩm, Enter tới Tồn kho đã lọc theo SKU', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const res = await page.request.get('/api/staff/products-index')
    expect(res.ok()).toBe(true)
    const { items } = (await res.json()) as { items: { sku: string; name: string }[] }
    const sku = items.find((p) => /\d/.test(p.sku))?.sku ?? items[0].sku

    await expect(page.getByRole('navigation', { name: 'Quản trị' })).toBeVisible()
    await page.keyboard.press('Control+k')
    await expect(palette(page)).toBeVisible()
    await expect(paletteInput(page)).toBeFocused()
    // Mở ra chưa gõ gì: danh sách lệnh.
    await expect(palette(page).getByRole('listbox')).toBeVisible()
    await expect(options(page).filter({ hasText: 'Tạo phiếu nhập mua' })).toBeVisible()
    await expect(palette(page).getByText(/Tìm sản phẩm trong/)).toBeVisible()
    await shot(page, 'vua-mo-1440')

    const searched = page.waitForResponse((r) => r.url().includes('/api/staff/search?'))
    await paletteInput(page).fill(sku)
    await searched
    await expect(options(page).first()).toContainText(sku)
    await expect(options(page).first()).toHaveAttribute('aria-selected', 'true')
    await expect(palette(page).getByText(/Đang tìm phiếu/)).toBeHidden()
    await shot(page, 'sku-1440')
    await page.keyboard.press('Enter')
    await page.waitForURL(
      (u) => u.pathname === '/admin/kho/ton-kho' && u.searchParams.get('q') === sku,
    )
    await expect(palette(page)).toBeHidden()
  })

  test('gõ "nhập mua" ra lệnh Tạo phiếu nhập mua, Enter tới trang tạo phiếu', async ({ page }) => {
    await page.keyboard.press('Control+k')
    await paletteInput(page).fill('nhập mua')
    await expect(options(page).first()).toContainText('Tạo phiếu nhập mua')
    await page.keyboard.press('Enter')
    await page.waitForURL(
      (u) => u.pathname === '/admin/kho/phieu/moi' && u.searchParams.get('type') === 'purchase',
    )
  })

  test('↓ chọn mục kế, gõ không dấu vẫn ra lệnh', async ({ page }) => {
    await page.keyboard.press('Control+k')
    await paletteInput(page).fill('kiem ke')
    const first = options(page).first()
    await expect(first).toContainText('Tạo phiếu kiểm kê')
    await page.keyboard.press('ArrowDown')
    await expect(first).toHaveAttribute('aria-selected', 'false')
    await page.keyboard.press('ArrowUp')
    await expect(first).toHaveAttribute('aria-selected', 'true')
    await expect(paletteInput(page)).toHaveAttribute(
      'aria-activedescendant',
      (await first.getAttribute('id'))!,
    )
  })

  test('đang gõ trong ô nhập: Ctrl+K vẫn mở, Esc đóng và trả tiêu điểm về ô đó; phím / không bị cướp', async ({
    page,
  }) => {
    await page.goto('/admin/collections/suppliers/create')
    const field = page.locator('#field-name')
    await field.click()
    await field.pressSequentially('Tấn')
    await page.keyboard.press('Control+k')
    await expect(palette(page)).toBeVisible()
    await expect(paletteInput(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(palette(page)).toBeHidden()
    await expect(field).toBeFocused()

    await page.keyboard.press('/')
    await expect(field).toHaveValue('Tấn/')
    await expect(palette(page)).toBeHidden()
  })

  test('ô tìm ở menu trái mở cùng hộp; phím / ngoài ô nhập cũng mở; Ctrl+K lần nữa thì đóng', async ({
    page,
  }) => {
    const navSearch = page.getByRole('button', { name: 'Tìm mã hàng, số phiếu, mã đơn…' })
    await navSearch.click()
    await expect(palette(page)).toBeVisible()
    await expect(paletteInput(page)).toBeFocused()
    await page.keyboard.press('Control+k')
    await expect(palette(page)).toBeHidden()
    await expect(navSearch).toBeFocused()

    await page.locator('body').click({ position: { x: 900, y: 600 } })
    await page.keyboard.press('/')
    await expect(palette(page)).toBeVisible()
    await expect(paletteInput(page)).toHaveValue('')
  })

  test('không có kết quả thì nói rõ; gõ 1 ký tự thì nhắc gõ thêm', async ({ page }) => {
    await page.keyboard.press('Control+k')
    await paletteInput(page).fill('zzqqxxkhongco')
    await expect(palette(page).getByText('Không có gì khớp “zzqqxxkhongco”.')).toBeVisible()
    await paletteInput(page).fill('q')
    await expect(palette(page).getByText(/Gõ thêm 1 ký tự/)).toBeVisible()
  })

  test('điện thoại 390px: hộp tìm đầy màn hình, không cuộn ngang, có nút Đóng', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.keyboard.press('Control+k')
    await expect(palette(page)).toBeVisible()
    await expect(palette(page).getByText('Tạo phiếu nhập mua')).toBeVisible()
    await shot(page, 'vua-mo-390')
    const box = await palette(page).boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(389)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    // Gõ tên hàng: kết quả dài vẫn nằm gọn trong 390px.
    const searched = page.waitForResponse((r) => r.url().includes('/api/staff/search?'))
    await paletteInput(page).fill('webcam')
    await searched
    await expect(options(page).first()).toBeVisible()
    await shot(page, 'sku-390')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    await palette(page).getByRole('button', { name: 'Đóng' }).click()
    await expect(palette(page)).toBeHidden()
  })

  test('phiếu, đơn hàng, nhà cung cấp từ máy chủ hiện thành nhóm có trạng thái; bấm phiếu thì mở phiếu', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.route('**/api/staff/search?*', (route) =>
      route.fulfill({
        json: {
          vouchers: [
            { id: 7, code: 'NM-2612-0007', type: 'purchase', status: 'posted' },
            { id: 5, code: 'NM-2612-0005', type: 'purchase', status: 'cancelled' },
          ],
          orders: [{ id: 9, code: 'QK261221-M7KD', customerName: 'Nguyễn Văn An', status: 'new' }],
          suppliers: [{ id: 3, name: 'Công ty TNHH Tấn Hưng' }],
        },
      }),
    )
    await page.keyboard.press('Control+k')
    await paletteInput(page).fill('NM-2612')
    const voucher = palette(page).getByRole('option', { name: 'Phiếu NM-2612-0007, Nhập mua' })
    await expect(voucher).toContainText('Đã ghi sổ')
    await expect(palette(page).getByRole('group', { name: 'Phiếu kho' })).toBeVisible()
    await expect(
      palette(page)
        .getByRole('group', { name: 'Đơn hàng' })
        .getByRole('option', { name: /QK261221-M7KD/ }),
    ).toContainText('Mới')
    await expect(
      palette(page).getByRole('group', { name: 'Nhà cung cấp' }).getByRole('option'),
    ).toHaveText(/Công ty TNHH Tấn Hưng/)
    await shot(page, 'chung-tu-1440')
    await voucher.click()
    await page.waitForURL((u) => u.pathname === '/admin/kho/phieu/7')
  })

  test('mất mạng: nói rõ phần nào không tìm được; "Thử lại" nạp lại danh mục sản phẩm', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    let offline = true
    await page.route('**/api/staff/products-index', (route) =>
      offline ? route.abort('internetdisconnected') : route.continue(),
    )
    await page.route('**/api/staff/search?*', (route) =>
      offline ? route.abort('internetdisconnected') : route.continue(),
    )
    await page.keyboard.press('Control+k')
    await paletteInput(page).fill('NM-26')
    await expect(palette(page).getByText(/Không tải được danh mục sản phẩm/)).toBeVisible()
    await expect(
      palette(page).getByText('Không tìm được phiếu, đơn hàng, nhà cung cấp. Gõ tiếp để thử lại.'),
    ).toBeVisible()
    // Tìm hỏng thì không kết luận là "không có gì khớp".
    await expect(palette(page).getByText(/Không có gì khớp/)).toBeHidden()
    await shot(page, 'loi-1440')
    offline = false
    await palette(page).getByRole('button', { name: 'Thử lại' }).click()
    await expect(palette(page).getByText(/Tìm sản phẩm trong/)).toBeVisible()
    await expect(palette(page).getByText(/Không tải được danh mục sản phẩm/)).toBeHidden()
  })

  test('danh mục sản phẩm cũ quá 60 giây thì nạp lại khi mở bảng: mã mới tạo tìm được', async ({
    page,
  }) => {
    // Đồng hồ giả (vẫn chạy như thật) để nhảy qua 60 giây; phải cài trước khi trang nạp.
    await page.clock.install()
    await page.reload()
    await expect(page.getByRole('navigation', { name: 'Quản trị' })).toBeVisible()
    await page.keyboard.press('Control+k')
    await expect(palette(page).getByText(/Tìm sản phẩm trong/)).toBeVisible()
    await page.keyboard.press('Escape')

    const sku = `MOI-${Date.now().toString(36).toUpperCase()}`
    const created = await page.request.post('/api/products', {
      data: { name: `Hàng mới ${sku}`, sku, price: 100000, status: 'draft' },
    })
    expect(created.ok()).toBe(true)

    await page.clock.fastForward(61_000)
    await page.keyboard.press('Control+k')
    await paletteInput(page).fill(sku)
    // Bản cũ hiện ngay, bản mới về ở nền rồi thay: mã mới xuất hiện mà không phải tải lại trang.
    await expect(options(page).first()).toContainText(sku)
  })
})
