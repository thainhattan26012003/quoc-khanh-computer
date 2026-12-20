import ExcelJS from 'exceljs'
import { expect, test, type Page } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)
const PREFIX = `TK-E2E-${RUN}`
const LIST = `/admin/kho/ton-kho?q=${PREFIX}`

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

type Made = { id: number; sku: string; name: string }

/** Ba mã của lần chạy này (SKU chung tiền tố để lọc bằng ô Tìm): hai mã sắp hết (tồn 2 và 1), một mã đủ hàng (10). */
async function seed(page: Page): Promise<Made[]> {
  const supplier = await createDoc(page, 'suppliers', { name: `NCC tồn kho ${RUN}` })
  const made: Made[] = []
  for (const [n, label] of [
    [1, 'Chuột sắp hết'],
    [2, 'Bàn phím sắp hết'],
    [3, 'Tai nghe đủ hàng'],
  ] as const) {
    const sku = `${PREFIX}-${n}`
    const name = `${label} ${RUN}`
    // Sản phẩm nháp: trang khách không thấy, các spec trang khách không bị ảnh hưởng.
    const p = await createDoc(page, 'products', { name, sku, price: 500_000, status: 'draft' })
    made.push({ id: p.id, sku, name })
  }
  const voucher = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    lines: made.map((p, i) => ({ product: p.id, qty: [2, 1, 10][i], unitCost: 300_000, vatRate: 10 })),
  })
  const post = await page.request.post(`/api/inventory-vouchers/${voucher.id}/post`)
  expect(post.ok(), await post.text()).toBe(true)
  return made
}

const table = (page: Page) => page.getByRole('region', { name: 'Bảng tồn kho' })
const bodyRows = (page: Page) => table(page).locator('tbody tr')

test('chưa đăng nhập: về trang đăng nhập, không thấy giá vốn', async ({ page }) => {
  await page.goto('/admin/kho/ton-kho')
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.getByText('Giá vốn BQ')).toHaveCount(0)
  expect((await page.request.get('/api/staff/export/ton-kho')).status()).toBe(401)
})

test('tab Sắp hết, chọn mã lập phiếu nhập, bấm hàng mở thẻ kho, tải Excel, điện thoại không cuộn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const [low1, low2, ok] = await seed(page)

  await page.goto(LIST)
  await expect(page.getByRole('heading', { level: 1, name: 'Tồn kho' })).toBeVisible()
  await expect(bodyRows(page)).toHaveCount(3)

  // Tab "Sắp hết": giữ ô tìm, chỉ còn hai mã tồn ≤ 3.
  const tabs = page.getByRole('navigation', { name: 'Lọc theo tình trạng tồn' })
  const lowTab = tabs.getByRole('link', { name: /^Sắp hết/ })
  await expect(lowTab).toContainText('2')
  await lowTab.click()
  await expect(page).toHaveURL(/filter=low/)
  await expect(page).toHaveURL(new RegExp(`q=${PREFIX}`))
  await expect(lowTab).toHaveAttribute('aria-current', 'page')
  await expect(bodyRows(page)).toHaveCount(2)
  await expect(table(page).getByText(ok.sku)).toHaveCount(0)
  for (const p of [low1, low2]) await expect(table(page).getByRole('row', { name: new RegExp(p.sku) })).toContainText('Sắp hết')

  // Chọn hai mã → thanh nổi → Tạo phiếu nhập kèm hai id.
  const bar = page.getByRole('region', { name: 'Thao tác với mã đã chọn' })
  await page.getByRole('checkbox', { name: `Chọn ${low1.sku}` }).check()
  await page.getByRole('checkbox', { name: `Chọn ${low2.sku}` }).check()
  await expect(bar).toContainText('Đã chọn 2 mã')
  // Ô ở tiêu đề: chọn hết trang thì đánh dấu; bỏ một ô thì không còn đánh dấu; bấm nó là chọn lại cả trang.
  const all = page.getByRole('checkbox', { name: 'Chọn mọi mã trên trang' })
  await expect(all).toBeChecked()
  await page.getByRole('checkbox', { name: `Chọn ${low2.sku}` }).uncheck()
  await expect(all).not.toBeChecked()
  await expect(bar).toContainText('Đã chọn 1 mã')
  await all.check()
  await expect(bar).toContainText('Đã chọn 2 mã')
  await bar.getByRole('link', { name: 'Tạo phiếu nhập' }).click()
  await expect(page).toHaveURL(/\/admin\/kho\/phieu\/moi\?type=purchase&products=/)
  const products = new URL(page.url()).searchParams.get('products')
  expect(products?.split(',').map(Number)).toEqual([low1.id, low2.id])

  // Bấm vào giữa hàng (không phải ô chọn) → thẻ kho của mã đó.
  await page.goto(LIST)
  await table(page).getByRole('row', { name: new RegExp(ok.sku) }).click()
  await expect(page).toHaveURL(`/admin/bao-cao?tab=the-kho&product=${ok.id}`)

  // Tải Excel: file .xlsx đúng ba mã của lần chạy này.
  await page.goto(LIST)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Tải Excel' }).click()])
  expect(download.suggestedFilename()).toMatch(/^ton-kho_\d{4}-\d{2}-\d{2}\.xlsx$/)
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(await download.path())
  const skus: unknown[] = []
  wb.worksheets[0].eachRow((r, n) => {
    if (n > 4 && r.getCell(1).value !== 'Tổng cộng') skus.push(r.getCell(2).value)
  })
  expect(skus).toEqual([low1.sku, low2.sku, ok.sku])

  // 390px: bảng cuộn trong khung của nó, trang không cuộn ngang (kể cả khi thanh chọn đang hiện).
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(LIST)
  await page.getByRole('checkbox', { name: `Chọn ${low1.sku}` }).check()
  await expect(bar).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  // Cuộn ngang bảng: ô chọn và SKU đứng yên (nhận ra hàng), cột tên trôi đi.
  const cells = table(page).getByRole('row', { name: new RegExp(low1.sku) }).getByRole('cell')
  const x = async (i: number) => (await cells.nth(i).boundingBox())!.x
  const [pick0, sku0, name0] = [await x(0), await x(1), await x(2)]
  expect(sku0).toBeGreaterThanOrEqual(pick0 + 50)
  await table(page).evaluate((el) => (el.scrollLeft = 300))
  expect(await table(page).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
  expect(await x(0)).toBeCloseTo(pick0, 0)
  expect(await x(1)).toBeCloseTo(sku0, 0)
  expect(await x(2)).toBeLessThan(name0 - 100)
  // Cuộn hết trang: thanh chọn không che phân trang.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const pager = (await page.getByRole('navigation', { name: 'Phân trang' }).boundingBox())!
  expect(pager.y + pager.height).toBeLessThanOrEqual((await bar.boundingBox())!.y)
})
