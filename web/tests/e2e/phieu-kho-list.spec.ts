import { expect, test, type Locator, type Page } from '@playwright/test'

// Phiếu kho, danh sách (T5): /admin/kho/phieu.
const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)
const SUPPLIER = `NCC danh sách ${RUN}`
// Ảnh chụp cho người duyệt: E2E_SHOTS=1 thì lưu vào docs/mock/quan-tri/shots.
const SHOTS = process.env.E2E_SHOTS === '1'

async function adminLogin(page: Page) {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
}

async function createDoc(page: Page, collection: string, data: Record<string, unknown>) {
  const res = await page.request.post(`/api/${collection}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).doc as { id: number }
}

async function countVouchers(page: Page, status?: string) {
  const where = status ? `&where[status][equals]=${status}` : ''
  const res = await page.request.get(`/api/inventory-vouchers?limit=1&depth=0${where}`)
  return ((await res.json()) as { totalDocs: number }).totalDocs
}

/** Chỉ bản đang hiện (bỏ bản ẩn còn sót trong DOM lúc Suspense thay chỗ). */
const visible = (l: Locator) => l.filter({ visible: true })

async function noHorizontalScroll(page: Page) {
  const o = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
  expect(o.w).toBeLessThanOrEqual(o.c)
}

test.describe.configure({ mode: 'serial' })

test('chưa đăng nhập: về trang đăng nhập, không thấy phiếu', async ({ page }) => {
  await page.goto('/admin/kho/phieu?status=draft')
  await expect(page).toHaveURL(/\/admin\/login\?redirect=/)
  await expect(page.getByRole('region', { name: 'Phiếu kho, mới nhất trước' })).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Phiếu kho' })).toHaveCount(0)
})

test('chưa có phiếu nào: trạng thái trống có nút "Nhập tồn đầu kỳ từ Excel"', async ({ page }) => {
  await adminLogin(page)
  // e2e-prepare xóa mọi phiếu trước khi chạy; spec khác chạy song song có thể đã tạo phiếu thì không kiểm được ở lần này.
  test.skip((await countVouchers(page)) > 0, 'CSDL kiểm thử đã có phiếu do spec khác chạy song song tạo')
  await page.goto('/admin/kho/phieu')
  // Thân trang đến sau qua Suspense: lúc React đang thay chỗ, bản ẩn và bản hiện có thể cùng nằm trong DOM.
  await expect(visible(page.getByText('Chưa có phiếu nào.'))).toBeVisible()
  await expect(visible(page.getByText('Bắt đầu bằng phiếu tồn đầu kỳ.'))).toBeVisible()
  await expect(visible(page.getByRole('link', { name: 'Nhập tồn đầu kỳ từ Excel' }))).toHaveAttribute('href', '/admin/excel')
  await expect(page.getByRole('region', { name: 'Phiếu kho, mới nhất trước' })).toHaveCount(0)
})

test('tab, lọc, mở phiếu, menu Tạo phiếu, điện thoại', async ({ page }) => {
  await adminLogin(page)
  const supplier = await createDoc(page, 'suppliers', { name: SUPPLIER })
  const product = await createDoc(page, 'products', { name: `Hàng danh sách ${RUN}`, sku: `DS-${RUN}`, price: 500000, status: 'draft' })
  const draft = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    invoiceNo: `HD${RUN}`,
    lines: [
      { product: product.id, qty: 2, unitCost: 100000, vatRate: 10 },
    ],
  })
  const posted = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    lines: [{ product: product.id, qty: 3, unitCost: 100000, vatRate: 10 }],
  })
  const post = await page.request.post(`/api/inventory-vouchers/${posted.id}/post`)
  expect(post.ok(), await post.text()).toBe(true)
  const { code } = (await post.json()) as { code: string }

  try {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/admin/kho/phieu')
    await expect(page.getByRole('heading', { level: 1, name: 'Phiếu kho' })).toBeVisible()
    const table = visible(page.getByRole('region', { name: 'Phiếu kho, mới nhất trước' }))
    const postedRow = table.getByRole('row').filter({ hasText: code })
    await expect(postedRow).toContainText(SUPPLIER)
    await expect(postedRow).toContainText('330.000₫')
    await expect(postedRow).toContainText('Đã ghi sổ')
    const draftRow = table.getByRole('row').filter({ hasText: '(chưa có số)' }).filter({ hasText: SUPPLIER })
    await expect(draftRow).toContainText('220.000₫')
    if (SHOTS) await page.screenshot({ path: '../docs/mock/quan-tri/shots/t5-phieu-kho-1440.png', fullPage: true })

    // Tab "Nháp": có số (ít nhất phiếu nháp của lần chạy này), bảng chỉ còn phiếu nháp. Spec khác chạy song song
    // có thể thêm hoặc xóa phiếu nháp bất cứ lúc nào, nên không so số tuyệt đối với API.
    const tabs = visible(page.getByRole('navigation', { name: 'Trạng thái phiếu' }))
    const draftTab = tabs.getByRole('link', { name: /^Nháp/ })
    const draftCount = Number((await draftTab.locator('span').innerText()).replace(/\D/g, ''))
    expect(draftCount).toBeGreaterThanOrEqual(1)
    await draftTab.click()
    await expect(page).toHaveURL(/\/admin\/kho\/phieu\?status=draft$/)
    await expect(draftTab).toHaveAttribute('aria-current', 'page')
    await expect(draftRow).toBeVisible()
    await expect(table.getByRole('row').filter({ hasText: code })).toHaveCount(0)
    const statuses = await table.locator('tbody tr td:last-child').allInnerTexts()
    expect(statuses.length).toBeGreaterThanOrEqual(1)
    expect(new Set(statuses.map((s) => s.trim()))).toEqual(new Set(['Nháp']))

    // Lọc bằng form GET: tìm số hóa đơn, giữ tab đang mở; "Xóa lọc (1)" bỏ lọc nhưng giữ tab.
    await visible(page.getByRole('searchbox', { name: 'Tìm' })).fill(`HD${RUN}`)
    await visible(page.getByRole('button', { name: 'Lọc', exact: true })).click()
    await expect(page).toHaveURL(new RegExp(`status=draft.*q=HD${RUN}`))
    await expect(table.locator('tbody tr')).toHaveCount(1)
    await expect(visible(page.getByText('Trang 1 / 1 · 1 phiếu'))).toBeVisible()
    await visible(page.getByRole('link', { name: 'Xóa lọc (1)' })).click()
    await expect(page).toHaveURL(/\/admin\/kho\/phieu\?status=draft$/)

    // Bấm cả hàng để mở phiếu: bấm vào ô "Đối tượng" (không phải liên kết). Lớp phủ của liên kết ở ô đầu nhận cú bấm,
    // nên Playwright coi ô bị che; force bỏ bước kiểm đó, cú bấm chuột vẫn là thật tại giữa ô.
    await draftRow.locator('td').nth(3).click({ force: true })
    await expect(page).toHaveURL(new RegExp(`/admin/kho/phieu/${draft.id}$`))

    // "Tạo phiếu" → "Nhập mua".
    await page.goto('/admin/kho/phieu')
    const newBtn = page.getByRole('button', { name: 'Tạo phiếu' })
    await expect(newBtn).toHaveAttribute('aria-expanded', 'false')
    await newBtn.click()
    const menu = page.getByRole('menu', { name: 'Tạo phiếu' })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('menuitem')).toHaveCount(6)
    if (SHOTS) await page.screenshot({ path: '../docs/mock/quan-tri/shots/t5-tao-phieu-1440.png', animations: 'disabled' })
    // Esc đóng và trả tiêu điểm về nút.
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(newBtn).toBeFocused()
    // Mở bằng bàn phím: tiêu điểm vào dòng đầu, ↓ sang dòng sau.
    await page.keyboard.press('Enter')
    await expect(menu.getByRole('menuitem').first()).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(menu.getByRole('menuitem', { name: /Nhập mua/ })).toBeFocused()
    await page.keyboard.press('Escape')
    await newBtn.click()
    await menu.getByRole('menuitem', { name: /Nhập mua/ }).click()
    await expect(page).toHaveURL(/\/admin\/kho\/phieu\/moi\?type=purchase$/)

    // Ngày sai trên URL: bỏ qua và báo, không lỗi. Năm 0000 và NUL trong q (sửa tay URL) cũng không gây 500.
    await page.goto('/admin/kho/phieu?from=2026-02-30')
    await expect(visible(page.getByText('Ngày lọc không hợp lệ'))).toBeVisible()
    const odd = await page.goto('/admin/kho/phieu?from=0000-01-01&to=0000-12-31&q=%00')
    expect(odd?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: 'Phiếu kho' })).toBeVisible()
    await expect(visible(page.getByText('Ngày lọc không hợp lệ'))).toBeVisible()
    await expect(table).toBeVisible()

    // 390px: trang không cuộn ngang, bảng cuộn trong khung của nó.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin/kho/phieu')
    await expect(table).toBeVisible()
    await noHorizontalScroll(page)
    if (SHOTS) await page.screenshot({ path: '../docs/mock/quan-tri/shots/t5-phieu-kho-390.png', fullPage: true })
    await page.getByRole('button', { name: 'Tạo phiếu' }).click()
    await expect(menu).toBeVisible()
    await noHorizontalScroll(page)
    const box = await menu.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(390)
    if (SHOTS) await page.screenshot({ path: '../docs/mock/quan-tri/shots/t5-tao-phieu-390.png', animations: 'disabled' })
  } finally {
    // Phiếu nháp xóa được; phiếu đã ghi sổ là chứng từ, để lại (e2e-prepare dọn ở lần chạy sau).
    await page.request.delete(`/api/inventory-vouchers/${draft.id}`)
  }
})
