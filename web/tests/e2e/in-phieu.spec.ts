import { expect, test, type Page } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)
// Ảnh màn hình thật cho báo cáo (SHOTS=1): docs/mock/quan-tri/shots/t15-*.png
const SHOTS = process.env.SHOTS ? '../docs/mock/quan-tri/shots/' : null

async function adminLogin(page: Page) {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
}

/** Print pages sit in their own root layout: no store header, footer, bottom bar, skip link or staff nav, only "In" + sheet. */
async function expectBarePrintPage(page: Page, shot: string) {
  await expect(page.getByRole('button', { name: 'In', exact: true })).toBeVisible()
  await expect(page.getByRole('banner')).toHaveCount(0)
  await expect(page.getByRole('contentinfo')).toHaveCount(0)
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Bỏ qua tới nội dung chính' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /giỏ hàng/i })).toHaveCount(0)
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    // The wide table scrolls inside the sheet; the page itself never scrolls sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    if (SHOTS) await page.screenshot({ path: `${SHOTS}t15-${shot}-${width}.png`, fullPage: true })
  }
  // On paper the sheet starts at the @page margin: the screen padding of <main> must not reach the printout.
  await page.emulateMedia({ media: 'print' })
  expect(await page.locator('#main').evaluate((el) => getComputedStyle(el).paddingLeft)).toBe('0px')
  await page.emulateMedia({ media: 'screen' })
  expect(await page.locator('#main').evaluate((el) => getComputedStyle(el).paddingLeft)).toBe('16px')
}

async function createDoc(page: Page, collection: string, data: Record<string, unknown>) {
  const res = await page.request.post(`/api/${collection}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).doc as { id: number; code?: string }
}

test('anonymous visitors are sent to the login page', async ({ page }) => {
  await page.goto('/nhanh/in/phieu/1')
  await expect(page).toHaveURL(/\/admin\/login/, { timeout: 30_000 })
})

test('a posted purchase voucher prints with the seven required contents', async ({ page }) => {
  await adminLogin(page)
  const supplier = await createDoc(page, 'suppliers', { name: `NCC in ${RUN}`, address: `12 Lê Lợi, Quận 1 ${RUN}` })
  // Draft products: staff APIs and print pages do not need published ones, and the storefront specs must not see them.
  const product = await createDoc(page, 'products', { name: `Hàng in e2e ${RUN}`, sku: `IN-E2E-${RUN}`, price: 1500000, status: 'draft' })
  const voucher = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    invoiceSymbol: '1C26TAA',
    invoiceNo: '0000123',
    invoiceDate: '2026-12-10',
    lines: [{ product: product.id, qty: 2, unitCost: 625000, vatRate: 10 }],
  })

  // Draft: watermark.
  await page.goto(`/nhanh/in/phieu/${voucher.id}`)
  await expect(page.getByText('NHÁP', { exact: true }).first()).toBeVisible()

  const post = await page.request.post(`/api/inventory-vouchers/${voucher.id}/post`)
  expect(post.ok(), await post.text()).toBe(true)
  const saved = (await (await page.request.get(`/api/inventory-vouchers/${voucher.id}?depth=0`)).json()) as { code: string; status: string }
  expect(saved.status).toBe('posted')

  await page.goto(`/nhanh/in/phieu/${voucher.id}`)
  const main = page.locator('#main')
  await expect(page.getByRole('heading', { name: 'PHIẾU NHẬP KHO' })).toBeVisible()
  await expect(main.getByText(saved.code).first()).toBeVisible()
  await expect(main.getByText(`NCC in ${RUN}`)).toBeVisible()
  await expect(main.getByText(`12 Lê Lợi, Quận 1 ${RUN}`)).toBeVisible()
  await expect(main.getByText('Theo hóa đơn 1C26TAA số 0000123 ngày 10/12/2026')).toBeVisible()
  await expect(main.getByText(`Hàng in e2e ${RUN}`)).toBeVisible()
  await expect(main.getByText('Nhập mua hàng')).toBeVisible()
  await expect(main.getByText('1.250.000₫').first()).toBeVisible()
  await expect(main.getByText('Một triệu hai trăm năm mươi nghìn đồng')).toBeVisible()
  await expect(main.getByText('Thủ kho')).toBeVisible()
  await expect(main.getByText('NHÁP', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'In', exact: true })).toBeVisible()
  await expect(main.getByTestId('print-company')).not.toHaveText('')
  await expectBarePrintPage(page, 'in-phieu')
})

test('a confirmed order prints a stock-issue slip', async ({ page }) => {
  await adminLogin(page)
  const product = await createDoc(page, 'products', { name: `Hàng đơn e2e ${RUN}`, sku: `IN-ORD-${RUN}`, price: 900000, status: 'draft' })
  const order = await createDoc(page, 'orders', {
    source: 'store',
    status: 'confirmed',
    customerName: `Khách in ${RUN}`,
    payment: 'cod',
    lines: [{ product: product.id, nameSnapshot: `Hàng đơn e2e ${RUN}`, unitPrice: 900000, qty: 1 }],
  })
  // The order's admin page links to its slip.
  await page.goto(`/admin/collections/orders/${order.id}`)
  await expect(page.getByRole('link', { name: 'In phiếu xuất kho' })).toHaveAttribute('href', `/nhanh/in/don/${order.code}`)

  await page.goto(`/nhanh/in/don/${order.code}`)
  const main = page.locator('#main')
  await expect(page.getByRole('heading', { name: 'PHIẾU XUẤT KHO' })).toBeVisible()
  await expect(main.getByText(order.code!).first()).toBeVisible()
  await expect(main.getByText(`Khách in ${RUN}`)).toBeVisible()
  await expect(main.getByText(`Xuất bán theo đơn ${order.code}`)).toBeVisible()
  await expectBarePrintPage(page, 'in-don')

  await page.goto('/nhanh/in/don/KHONG-CO')
  await expect(main.getByText(/404|không tìm thấy|could not be found/i).first()).toBeVisible()
})
