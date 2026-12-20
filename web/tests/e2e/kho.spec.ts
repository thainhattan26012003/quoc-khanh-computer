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

async function createDoc(page: Page, collection: string, data: Record<string, unknown>) {
  const res = await page.request.post(`/api/${collection}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).doc as { id: number }
}

test('accountant posts, cancels and copies a purchase voucher in the admin', async ({ page }) => {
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

  await page.goto(`/admin/collections/inventory-vouchers/${voucher.id}`)
  const post = page.getByRole('button', { name: 'Ghi sổ', exact: true })
  await expect(post).toBeVisible()
  await expect(post).toBeEnabled()
  // A draft prints too (with the NHÁP mark): the preview before posting.
  await expect(page.getByRole('link', { name: 'In phiếu' })).toHaveAttribute('href', `/nhanh/in/phieu/${voucher.id}`)
  // Unsaved edits would be left out of the posting: the button waits for Save.
  await page.locator('#field-lines__0__qty').fill('4')
  await expect(post).toBeDisabled()
  await expect(page.getByText('Lưu phiếu trước khi ghi sổ')).toBeVisible()
  await page.getByRole('button', { name: /^(Lưu|Save)$/ }).first().click()
  await expect(post).toBeEnabled()
  await expect(page.getByText('Lưu phiếu trước khi ghi sổ')).toHaveCount(0)
  await page.locator('#field-lines__0__qty').fill('3')
  await page.getByRole('button', { name: /^(Lưu|Save)$/ }).first().click()
  await expect(post).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Hủy phiếu' })).toHaveCount(0)
  await post.click()

  await expect(page.getByText('Đã ghi sổ').first()).toBeVisible()
  const saved = (await getJson(page, `/api/inventory-vouchers/${voucher.id}?depth=0`)) as { code: string; status: string }
  expect(saved.status).toBe('posted')
  expect(saved.code).toMatch(/^NM-/)
  await expect(page.getByText(/NM-\d{4}-\d{4}/).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ghi sổ', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^(Lưu|Save)$/ })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'In phiếu' })).toHaveAttribute('href', `/nhanh/in/phieu/${voucher.id}`)

  // The action bar stays inside the phone viewport.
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

  await page.goto(`/admin/collections/inventory-vouchers/${voucher.id}`)
  await page.getByRole('button', { name: 'Hủy phiếu' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Cần lý do hủy phiếu') // reason is required
  await dialog.getByLabel('Lý do hủy').fill('Nhập nhầm')
  await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click()

  await expect(page.getByText('Đã hủy: Nhập nhầm')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hủy phiếu' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ghi sổ', exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'In phiếu' })).toBeVisible()
  const o2 = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }))
  expect(o2.w).toBeLessThanOrEqual(o2.c)

  await page.getByRole('button', { name: 'Chép thành phiếu mới' }).click()
  await page.waitForURL((url) => /\/inventory-vouchers\/\d+$/.test(url.pathname) && !url.pathname.endsWith(`/${voucher.id}`))
  const newId = Number(page.url().match(/(\d+)$/)![1])
  expect(newId).not.toBe(voucher.id)
  const copy = (await getJson(page, `/api/inventory-vouchers/${newId}?depth=0`)) as { status: string; lines: unknown[] }
  expect(copy.status).toBe('draft')
  expect(copy.lines).toHaveLength(1)
  await expect(page.getByRole('button', { name: 'Ghi sổ', exact: true })).toBeVisible()
})

test('a failed post shows the API error as-is', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await adminLogin(page)
  const product = await createDoc(page, 'products', { name: `Hàng lỗi e2e ${RUN}`, sku: `KHO-ERR-${RUN}`, price: 1000, status: 'draft' })
  const out = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    lines: [{ product: product.id, qty: 1, unitCost: 1000, vatRate: 10 }],
  })
  await page.goto(`/admin/collections/inventory-vouchers/${out.id}`)
  await page.getByRole('button', { name: 'Ghi sổ', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Thiếu nhà cung cấp' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ghi sổ', exact: true })).toBeVisible()
})
