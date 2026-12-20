import { expect, test, type Page } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)
const PREFIX = `SK-E2E-${RUN}`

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

async function post(page: Page, path: string, data?: Record<string, unknown>) {
  const res = await page.request.post(path, data ? { data } : undefined)
  expect(res.ok(), await res.text()).toBe(true)
  return res.json()
}

/**
 * Hai mã của lần chạy này. Phiếu nhập 1: mã 1 nhập 2, mã 2 nhập 4 (giữ). Phiếu nhập 2: mã 1 nhập 5, rồi hủy
 * (dòng gốc +5 và dòng đảo −5, cả hai đã hủy).
 */
async function seed(page: Page) {
  const supplier = await createDoc(page, 'suppliers', { name: `NCC sổ kho ${RUN}` })
  const p1 = await createDoc(page, 'products', { name: `Chuột sổ kho ${RUN}`, sku: `${PREFIX}-1`, price: 400_000, status: 'draft' })
  const p2 = await createDoc(page, 'products', { name: `Bàn phím sổ kho ${RUN}`, sku: `${PREFIX}-2`, price: 900_000, status: 'draft' })
  const v1 = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    lines: [
      { product: p1.id, qty: 2, unitCost: 300_000, vatRate: 10 },
      { product: p2.id, qty: 4, unitCost: 700_000, vatRate: 10 },
    ],
  })
  const { code } = (await post(page, `/api/inventory-vouchers/${v1.id}/post`)) as { code: string }
  const v2 = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    lines: [{ product: p1.id, qty: 5, unitCost: 320_000, vatRate: 10 }],
  })
  await post(page, `/api/inventory-vouchers/${v2.id}/post`)
  await post(page, `/api/inventory-vouchers/${v2.id}/cancel`, { reason: 'Nhập nhầm' })
  return { p1: { ...p1, sku: `${PREFIX}-1` }, v1: { id: v1.id, code } }
}

const table = (page: Page) => page.getByRole('region', { name: 'Sổ kho, mới nhất trước' })
const bodyRows = (page: Page) => table(page).locator('tbody tr')

test('chưa đăng nhập: về trang đăng nhập, không thấy sổ kho', async ({ page }) => {
  await page.goto('/admin/kho/so-kho')
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.getByText('Giá trị sau')).toHaveCount(0)
  expect((await page.request.get('/api/staff/export/so-kho')).status()).toBe(401)
})

test('lọc theo sản phẩm bằng ô gõ tìm, cột Đổi có dấu, dòng đã hủy gạch ngang, mở phiếu, điện thoại không cuộn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const { p1, v1 } = await seed(page)

  await page.goto('/admin/kho/so-kho')
  await expect(page.getByRole('heading', { level: 1, name: 'Sổ kho' })).toBeVisible()

  // Gõ SKU vào ô Sản phẩm, Enter: lọc theo mã đó.
  const pick = page.getByRole('combobox', { name: 'Sản phẩm' })
  await pick.fill(p1.sku)
  await expect(page.getByRole('option', { name: new RegExp(p1.sku) })).toBeVisible()
  await pick.press('Enter')
  await expect(page).toHaveURL(new RegExp(`product=${p1.id}`))
  await expect(bodyRows(page)).toHaveCount(1)
  const live = bodyRows(page).first()
  await expect(live).toContainText(p1.sku)
  await expect(live).toContainText('Nhập mua')
  await expect(live).toContainText('+2')
  await expect(page.getByRole('button', { name: `Bỏ lọc sản phẩm ${p1.sku}` })).toBeVisible()
  // Nút Tải Excel mang đúng bộ lọc.
  const excel = page.getByRole('link', { name: 'Tải Excel' })
  await expect(excel).toHaveAttribute('href', new RegExp(`^/api/staff/export/so-kho\\?from=\\d{4}-\\d{2}-\\d{2}&to=\\d{4}-\\d{2}-\\d{2}&product=${p1.id}$`))

  // Bật "Hiện dòng đã hủy": thêm dòng gốc và dòng đảo của phiếu đã hủy, gạch ngang.
  await page.getByRole('checkbox', { name: 'Hiện dòng đã hủy' }).check()
  await page.getByRole('button', { name: 'Lọc', exact: true }).click()
  await expect(page).toHaveURL(/cancelled=1/)
  await expect(bodyRows(page)).toHaveCount(3)
  const voided = bodyRows(page).filter({ hasText: 'Đã hủy' })
  await expect(voided).toHaveCount(2)
  await expect(voided.filter({ hasText: '−5' })).toHaveCount(1)
  await expect(voided.filter({ hasText: '+5' })).toHaveCount(1)
  for (const row of await voided.all()) {
    const struck = await row.locator('s').first().evaluate((el) => getComputedStyle(el).textDecorationLine)
    expect(struck).toContain('line-through')
  }
  const kept = bodyRows(page).filter({ hasNotText: 'Đã hủy' })
  await expect(kept).toHaveCount(1)
  await expect(kept.locator('s')).toHaveCount(0)

  // Điện thoại: trang không cuộn ngang, bảng cuộn trong khung của nó.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(bodyRows(page)).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

  // Bấm số phiếu mở phiếu.
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.reload()
  await kept.getByRole('link', { name: v1.code }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/kho/phieu/${v1.id}$`))
})

test('chứng từ không có trong kỳ: thông báo trống, có Xóa lọc', async ({ page }) => {
  await adminLogin(page)
  await page.goto(`/admin/kho/so-kho?code=${PREFIX}-KHONG-CO`)
  await expect(table(page).getByText('Không có dòng nào khớp bộ lọc.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Xóa lọc (1)' })).toHaveAttribute('href', '/admin/kho/so-kho')
})

test('kỳ sai trên đường dẫn: cảnh báo, không lỗi', async ({ page }) => {
  await adminLogin(page)
  const res = await page.goto('/admin/kho/so-kho?range=custom&from=0000-01-01&to=0000-01-01&code=%00')
  expect(res?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1, name: 'Sổ kho' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Kỳ trong đường dẫn không hợp lệ' })).toBeVisible()
})
