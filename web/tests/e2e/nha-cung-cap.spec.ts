import { expect, test, type Page } from '@playwright/test'

// T13: khối "Mua hàng" ở form nhà cung cấp, khối "Tồn kho" ở form sản phẩm, ô trạng thái / tiền / tồn ở danh sách.
const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)
// Ảnh màn hình thật cho báo cáo (SHOTS=1): docs/mock/quan-tri/shots/t13-*.png
const SHOTS = process.env.SHOTS ? '../docs/mock/quan-tri/shots/' : null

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
  return (await res.json()).doc as { id: number; code?: string }
}

/** Ở 390px trang không cuộn ngang (bảng chỉ cuộn trong khung của nó). Báo kèm các phần tử lòi ra bên phải. */
async function expectNoSideScroll(page: Page, what: string) {
  await page.setViewportSize({ width: 390, height: 900 })
  await page.waitForTimeout(300)
  const r = await page.evaluate(() => {
    const el = document.documentElement
    // Phần tử lòi ra mà không nằm trong khung tự cuộn / cắt (overflow khác visible) mới làm trang cuộn ngang.
    const inScroller = (e: Element) => {
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return true
      return false
    }
    const off = [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > el.clientWidth + 0.5 && !inScroller(e))
      .slice(0, 5)
      .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 60)}`)
    return { scroll: el.scrollWidth, client: el.clientWidth, off }
  })
  expect(r.scroll, `${what}: ${r.off.join(' | ')}`).toBeLessThanOrEqual(r.client)
  await page.setViewportSize({ width: 1440, height: 900 })
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${SHOTS}t13-${name}-${width}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}

test('chưa đăng nhập: form nhà cung cấp về trang đăng nhập, endpoint 401 không lộ số', async ({ page }) => {
  await page.goto('/admin/collections/suppliers/1')
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.getByText('Mua hàng')).toHaveCount(0)
  for (const url of ['/api/staff/suppliers/1/summary', '/api/staff/products/1/stock']) {
    const res = await page.request.get(url)
    expect(res.status(), url).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthorized' })
  }
})

test('form nhà cung cấp có khối "Mua hàng", form sản phẩm có khối "Tồn kho"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)

  const supplier = await createDoc(page, 'suppliers', { name: `NCC T13 ${RUN}` })
  // Sản phẩm nháp: trang khách của các spec khác không thấy nó.
  const product = await createDoc(page, 'products', { name: `Hàng T13 ${RUN}`, sku: `T13-${RUN}`, price: 790000, status: 'draft', lowStockThreshold: 3 })
  const voucher = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    lines: [{ product: product.id, qty: 5, unitCost: 600000, vatRate: 8 }],
  })
  const posted = await page.request.post(`/api/inventory-vouchers/${voucher.id}/post`)
  expect(posted.ok(), await posted.text()).toBe(true)
  const { code } = (await posted.json()) as { code: string }

  const summary = await page.request.get(`/api/staff/suppliers/${supplier.id}/summary`)
  expect(summary.status()).toBe(200)
  expect(await summary.json()).toMatchObject({ voucherCount: 1, purchasedMonth: 3_240_000 })

  await page.goto(`/admin/collections/suppliers/${supplier.id}`)
  const buy = page.getByRole('region', { name: 'Mua hàng' })
  await expect(buy).toBeVisible()
  await expect(buy.getByText('Số phiếu nhập')).toBeVisible()
  await expect(buy.locator('dd').nth(2)).toHaveText('1')
  await expect(buy.getByText('3.240.000', { exact: false }).first()).toBeVisible()
  const link = buy.getByRole('link', { name: code })
  await expect(link).toHaveAttribute('href', `/admin/kho/phieu/${voucher.id}`)
  await expect(buy.getByText(`T13-${RUN}`)).toBeVisible()
  await expectNoSideScroll(page, 'form nhà cung cấp')
  await shot(page, 'nha-cung-cap')

  // Nhà cung cấp mới tạo chưa có phiếu: số 0 và lời nhắc, không lỗi.
  const empty = await createDoc(page, 'suppliers', { name: `NCC trống T13 ${RUN}` })
  await page.goto(`/admin/collections/suppliers/${empty.id}`)
  await expect(page.getByRole('region', { name: 'Mua hàng' }).getByText('Chưa nhập hàng từ nhà cung cấp này.')).toBeVisible()

  await page.goto(`/admin/collections/products/${product.id}`)
  const stock = page.getByRole('region', { name: /^Tồn kho/ })
  await expect(stock).toBeVisible()
  await expect(stock.getByRole('link', { name: 'Xem thẻ kho' })).toHaveAttribute('href', `/admin/bao-cao?tab=the-kho&product=${product.id}`)
  await expect(stock.locator('dd').first()).toHaveText('5')
  await expect(stock.getByText('600.000', { exact: false }).first()).toBeVisible()
  await expect(stock.getByRole('link', { name: code })).toHaveAttribute('href', `/admin/kho/phieu/${voucher.id}`)
  await expectNoSideScroll(page, 'form sản phẩm')
  await shot(page, 'san-pham')

  await page.goto('/admin/collections/suppliers')
  await expect(page.getByText(`NCC T13 ${RUN}`)).toBeVisible()
  await expectNoSideScroll(page, 'danh sách nhà cung cấp')
})

test('danh sách: trạng thái đơn là huy hiệu chữ Việt, mã hết hàng có chữ "Hết hàng"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)

  const product = await createDoc(page, 'products', { name: `Hàng hết T13 ${RUN}`, sku: `T13-HET-${RUN}`, price: 450000, status: 'draft' })
  const order = await createDoc(page, 'orders', {
    source: 'store',
    customerName: `Khách T13 ${RUN}`,
    payment: 'cod',
    lines: [{ product: product.id, nameSnapshot: 'Hàng hết', unitPrice: 450000, qty: 1 }],
  })

  await page.goto(`/admin/collections/orders?search=${encodeURIComponent(order.code ?? '')}`)
  const orderRow = page.getByRole('row').filter({ hasText: order.code ?? '' })
  await expect(orderRow).toHaveCount(1)
  const badge = orderRow.locator('[class*="badge"]')
  await expect(badge).toHaveText('Mới')
  await expect(orderRow.getByText('450.000', { exact: false })).toBeVisible()
  await expectNoSideScroll(page, 'danh sách đơn hàng')
  await shot(page, 'ds-don-hang')

  await page.goto(`/admin/collections/products?search=${encodeURIComponent(`T13-HET-${RUN}`)}`)
  const productRow = page.getByRole('row').filter({ hasText: `T13-HET-${RUN}` })
  await expect(productRow).toHaveCount(1)
  await expect(productRow.getByText('Hết hàng')).toBeVisible()
  await expect(productRow.locator('[class*="badge"]').filter({ hasText: 'Nháp' })).toBeVisible()
  await expect(productRow.getByText('450.000', { exact: false })).toBeVisible()
  await page.goto('/admin/collections/products')
  await expectNoSideScroll(page, 'danh sách sản phẩm')
  await shot(page, 'ds-san-pham')
})
