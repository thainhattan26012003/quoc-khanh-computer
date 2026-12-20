import { expect, test, type Page } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)

async function adminLogin(page: Page) {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
}

// The Next dev server can reset a connection while it recompiles a route: retry plain reads.
async function getJson(page: Page, url: string) {
  for (let i = 0; ; i++) {
    try {
      return await (await page.request.get(url)).json()
    } catch (e) {
      if (i >= 3) throw e
      await page.waitForTimeout(1000)
    }
  }
}

/** Đợi trình soạn hiện hẳn (Suspense còn giữ một bản ẩn trong ~0,5s đầu). */
async function openDoc(page: Page, url: string) {
  await page.goto(url)
  await expect(page.locator('[hidden] [data-voucher-doc]')).toHaveCount(0)
  await expect(page.locator('[data-voucher-doc]')).toBeVisible()
}

async function createDoc(page: Page, collection: string, data: Record<string, unknown>) {
  const res = await page.request.post(`/api/${collection}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).doc as { id: number }
}

// Phiếu kho mở ở trình soạn /admin/kho/phieu/:id (T7); collection inventory-vouchers ẩn khỏi giao diện Payload.
// Luồng đủ (bàn phím, dán Excel, kiểm kê, 1.100 dòng, hai tab) ở phieu-kho-editor.spec.ts.
test('accountant posts, cancels and copies a purchase voucher on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await adminLogin(page)

  const supplier = await createDoc(page, 'suppliers', { name: `NCC e2e ${RUN}` })
  // Draft products: the admin does not need published ones, and the storefront specs must not see them.
  const product = await createDoc(page, 'products', { name: `Hàng kho e2e ${RUN}`, sku: `KHO-E2E-${RUN}`, price: 1500000, status: 'draft' })
  const voucher = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    lines: [{ product: product.id, qty: 3, unitCost: 1000000, vatRate: 10 }],
  })

  // The old Payload form is gone: the collection is hidden from the admin.
  await page.goto(`/admin/collections/inventory-vouchers/${voucher.id}`)
  await expect(page.locator('.not-found')).toBeVisible()

  await openDoc(page, `/admin/kho/phieu/${voucher.id}`)
  const bar = page.getByTestId('edit-bar').filter({ visible: true })
  const post = bar.getByRole('button', { name: 'Ghi sổ', exact: true })
  await expect(post).toBeEnabled()
  // A draft is not cancelled: it is posted, or deleted.
  await expect(page.getByRole('button', { name: 'Hủy phiếu' })).toHaveCount(0)
  // A draft prints too (with the NHÁP mark): the preview before posting.
  await expect(page.getByRole('link', { name: 'In' })).toHaveAttribute('href', `/nhanh/in/phieu/${voucher.id}`)
  // Unsaved edits would be left out of the posting: the button waits for Save.
  await page.getByRole('textbox', { name: 'Số lượng dòng 1' }).fill('4')
  await expect(post).toBeDisabled()
  await bar.getByRole('button', { name: 'Lưu nháp' }).click()
  await expect(post).toBeEnabled()
  await page.getByRole('textbox', { name: 'Số lượng dòng 1' }).fill('3')
  await bar.getByRole('button', { name: 'Lưu nháp' }).click()
  await expect(post).toBeEnabled()
  await post.click()
  await page.getByRole('dialog', { name: /Ghi sổ/ }).getByRole('button', { name: 'Ghi sổ', exact: true }).click()

  await expect(page.getByTestId('voucher-stamp').filter({ visible: true })).toHaveText('Đã ghi sổ')
  const saved = (await getJson(page, `/api/inventory-vouchers/${voucher.id}?depth=0`)) as { code: string; status: string }
  expect(saved.status).toBe('posted')
  expect(saved.code).toMatch(/^NM-\d{4}-\d{4}$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Phiếu nhập mua ${saved.code}`)
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0)
  const overflow = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
  expect(overflow.w).toBeLessThanOrEqual(overflow.c)

  const prod = (await getJson(page, `/api/products/${product.id}?depth=0`)) as { avgCost: number; stockQty: number }
  expect(prod.stockQty).toBe(3)
  expect(prod.avgCost).toBe(1000000)
  await page.goto(`/admin/collections/products/${product.id}`)
  // Nhãn của trường (khối "Tồn kho" của T13 cũng có chữ "Giá vốn bình quân").
  await expect(page.locator('label[for="field-avgCost"]')).toHaveText('Giá vốn bình quân')
  await expect(page.locator('#field-avgCost')).toHaveValue(/1[.,]?000[.,]?000/)
  await expect(page.locator('#field-stockQty')).toBeDisabled()

  await openDoc(page, `/admin/kho/phieu/${voucher.id}`)
  await page.getByRole('button', { name: 'Hủy phiếu' }).click()
  const dialog = page.getByRole('dialog', { name: /Hủy phiếu/ })
  await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Cần lý do hủy phiếu') // reason is required
  await dialog.getByLabel('Lý do hủy').fill('Nhập nhầm')
  await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click()

  await expect(page.getByTestId('voucher-stamp').filter({ visible: true })).toHaveText('Đã hủy')
  await expect(page.getByText('Lý do: Nhập nhầm').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hủy phiếu' })).toHaveCount(0)
  const o2 = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
  expect(o2.w).toBeLessThanOrEqual(o2.c)

  await page.getByRole('button', { name: 'Chép thành phiếu mới' }).click()
  await page.waitForURL((url) => /\/admin\/kho\/phieu\/\d+$/.test(url.pathname) && !url.pathname.endsWith(`/${voucher.id}`))
  const newId = Number(new URL(page.url()).pathname.match(/(\d+)$/)![1])
  const copy = (await getJson(page, `/api/inventory-vouchers/${newId}?depth=0`)) as { status: string; lines: unknown[] }
  expect(copy.status).toBe('draft')
  expect(copy.lines).toHaveLength(1)
  await expect(page.getByTestId('edit-bar').filter({ visible: true }).getByRole('button', { name: 'Ghi sổ', exact: true })).toBeVisible()
})

test('a voucher that cannot be posted lists the problems and keeps the button off', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await adminLogin(page)
  const product = await createDoc(page, 'products', { name: `Hàng lỗi e2e ${RUN}`, sku: `KHO-ERR-${RUN}`, price: 1000, status: 'draft' })
  const out = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    lines: [{ product: product.id, qty: 1, unitCost: 1000, vatRate: 10 }],
  })
  await openDoc(page, `/admin/kho/phieu/${out.id}`)
  await page.getByTestId('edit-bar').filter({ visible: true }).getByRole('button', { name: 'Ghi sổ', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: /Ghi sổ/ })
  await expect(dialog.getByRole('alert').filter({ hasText: 'Thiếu nhà cung cấp' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Ghi sổ', exact: true })).toBeDisabled()
})
