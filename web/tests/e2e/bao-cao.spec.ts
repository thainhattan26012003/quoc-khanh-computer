import { expect, test, type Page } from '@playwright/test'
import { adminLogin } from './admin'
import { one } from './settled'

const RUN = Date.now().toString(36)

async function createDoc(page: Page, collection: string, data: Record<string, unknown>) {
  const res = await page.request.post(`/api/${collection}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).doc as { id: number; code?: string }
}

/** Ngày Việt Nam `YYYY-MM-DD` (UTC+7, không đổi giờ). */
const vnToday = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
function lastMonth(today: string) {
  const [y, m] = today.split('-').map(Number)
  const from = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10)
  const to = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10)
  return { from, to }
}
const params = (url: string) => Object.fromEntries(new URL(url).searchParams)

test('anonymous visitors land on the admin login and see no report data', async ({ page }) => {
  await page.goto('/admin/bao-cao?tab=lai-gop')
  await expect(page).toHaveURL(/\/admin\/login/, { timeout: 45_000 })
  await expect(page.getByRole('region', { name: 'Bảng lãi gộp' })).toHaveCount(0)
  // The old staff URL redirects to the admin screen, which sends anonymous visitors to the login too.
  await page.goto('/nhanh/bao-cao')
  await expect(page).toHaveURL(/\/admin\/login/, { timeout: 45_000 })
  await expect(page.getByRole('region', { name: 'Bảng nhập xuất tồn' })).toHaveCount(0)
})

test('the old /nhanh/bao-cao URL moves to /admin/bao-cao and keeps its query', async ({ page }) => {
  await adminLogin(page)
  // Server-side redirect (next.config redirects): no intermediate page with the shop header.
  const res = await page.request.get('/nhanh/bao-cao?tab=the-kho&from=2026-12-01&product=7', { maxRedirects: 0 })
  expect(res.status()).toBe(307)
  expect(res.headers().location).toMatch(/^(https?:\/\/[^/]+)?\/admin\/bao-cao\?tab=the-kho&from=2026-12-01&product=7$/)
  await page.goto('/nhanh/bao-cao?tab=lai-gop&from=2026-12-01&to=2026-12-20')
  await expect(page).toHaveURL(/\/admin\/bao-cao\?/, { timeout: 45_000 })
  expect(params(page.url())).toMatchObject({ tab: 'lai-gop', from: '2026-12-01', to: '2026-12-20' })
  await expect(page.getByRole('region', { name: 'Bảng lãi gộp' })).toBeVisible()
  // A custom period from the old link: the Excel file covers exactly those days.
  await expect(page.getByRole('link', { name: 'Tải Excel' })).toHaveAttribute(
    'href',
    '/api/stock-movements/reports/lai-gop?from=2026-12-01&to=2026-12-20&group=day',
  )
})

test('staff see the stock summary inside the admin shell, switch to last month, and download it', async ({
  page,
}) => {
  await adminLogin(page)
  await page.goto('/admin/bao-cao')
  await expect(page.getByRole('heading', { level: 1, name: 'Báo cáo' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Quản trị' })).toBeVisible()
  // No storefront frame: the customer header (with its cart) is gone.
  await expect(page.locator('header').filter({ hasText: 'Giỏ hàng' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Bảng nhập xuất tồn' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tổng của báo cáo' })).toContainText('Tồn đầu kỳ')

  const link = page.getByRole('link', { name: 'Tải Excel' })
  const today = vnToday()
  await expect(link).toHaveAttribute(
    'href',
    `/api/stock-movements/reports/nhap-xuat-ton?from=${today.slice(0, 8)}01&to=${today}`,
  )
  const res = await page.request.get((await link.getAttribute('href'))!)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('spreadsheetml.sheet')

  await page.getByRole('link', { name: 'Tháng trước' }).click()
  await expect(page).toHaveURL(/range=last-month/)
  const prev = lastMonth(today)
  await expect(page.getByRole('link', { name: 'Tháng trước' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(link).toHaveAttribute(
    'href',
    `/api/stock-movements/reports/nhap-xuat-ton?from=${prev.from}&to=${prev.to}`,
  )
  await expect(
    page
      .getByRole('navigation', { name: 'Loại báo cáo' })
      .getByRole('link', { name: 'Nhập – xuất – tồn' }),
  ).toHaveAttribute('aria-current', 'page')
})

test('bad URL values fall back to defaults with a warning, never a server error', async ({
  page,
}) => {
  await adminLogin(page)
  const thisMonth = `from=${vnToday().slice(0, 8)}01&to=${vnToday()}`
  const cases = [
    // Year 0000 passes a JS date round trip but Postgres rejects it.
    '/admin/bao-cao?range=custom&from=0000-01-01&to=0000-01-02',
    '/admin/bao-cao?from=0000-01-01&to=0000-01-02',
    '/admin/bao-cao?range=custom&from=2026-13-40&to=x',
  ]
  for (const url of cases) {
    const res = await page.goto(url)
    expect(res?.status(), url).toBe(200)
    await expect(page.getByText('Kỳ xem không hợp lệ'), url).toBeVisible()
    await expect(page.getByRole('link', { name: 'Tải Excel' }), url).toHaveAttribute(
      'href',
      `/api/stock-movements/reports/nhap-xuat-ton?${thisMonth}`,
    )
  }
  // staffCtx bỏ ký tự điều khiển ở mọi tham số: chỉ có NUL thì như không có tham số (tháng này, chưa chọn mã), không cảnh báo.
  await page.goto('/admin/bao-cao?range=%00')
  await expect(page.getByRole('link', { name: 'Tải Excel' })).toHaveAttribute('href', `/api/stock-movements/reports/nhap-xuat-ton?${thisMonth}`)
  await expect(page.getByText('Kỳ xem không hợp lệ')).toHaveCount(0)
  await page.goto('/admin/bao-cao?tab=the-kho&product=%00')
  await expect(page.getByText('Chọn một sản phẩm để xem thẻ kho')).toBeVisible()
  await expect(page.getByText('Mã sản phẩm trên đường dẫn không hợp lệ')).toHaveCount(0)
  for (const url of [
    '/admin/bao-cao?tab=the-kho&product=abc',
    '/admin/bao-cao?tab=the-kho&product=9999999999',
  ]) {
    const res = await page.goto(url)
    expect(res?.status(), url).toBe(200)
    await expect(page.getByText('Mã sản phẩm trên đường dẫn không hợp lệ'), url).toBeVisible()
    await expect(page.getByText('Chọn một sản phẩm để xem thẻ kho'), url).toBeVisible()
  }
  // A well-formed id with no product: a clear message and no Excel file to download.
  await page.goto('/admin/bao-cao?tab=the-kho&product=999999999')
  // While the Suspense body streams in, React briefly holds a hidden copy: wait for the single settled one.
  await expect(
    await one(page.getByText('Không tìm thấy sản phẩm này.')),
  ).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tải Excel' })).toHaveCount(0)
  const res = await page.goto('/admin/bao-cao?tab=%00&group=%00&product=%00')
  expect(res?.status()).toBe(200)
  await expect(page.getByRole('region', { name: 'Bảng nhập xuất tồn' })).toBeVisible()
  await page.goto('/admin/bao-cao?tab=lai-gop&group=%00')
  await expect(page.getByRole('region', { name: 'Bảng lãi gộp' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tải Excel' })).toHaveAttribute('href', /group=day$/)
})

test('drill down: SKU opens its stock card for the same days, a document number opens the ledger, the picker finds a product', async ({
  page,
}) => {
  await adminLogin(page)
  const sku = `BC-E2E-${RUN}`
  const supplier = await createDoc(page, 'suppliers', { name: `NCC báo cáo ${RUN}` })
  const product = await createDoc(page, 'products', {
    name: `Hàng báo cáo e2e ${RUN}`,
    sku,
    price: 1500000,
    status: 'draft',
  })
  const voucher = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: supplier.id,
    invoiceSymbol: '1C26TBC',
    invoiceNo: `BC${RUN}`,
    lines: [{ product: product.id, qty: 5, unitCost: 1000000, vatRate: 10 }],
  })
  const posted = await page.request.post(`/api/inventory-vouchers/${voucher.id}/post`)
  expect(posted.ok(), await posted.text()).toBe(true)
  const { code } = (await posted.json()) as { code: string }
  expect(code).toMatch(/^NM-/)
  await createDoc(page, 'orders', {
    source: 'store',
    status: 'confirmed',
    customerName: `Khách báo cáo ${RUN}`,
    payment: 'cod',
    lines: [
      { product: product.id, nameSnapshot: `Hàng báo cáo e2e ${RUN}`, unitPrice: 1650000, qty: 2 },
    ],
  })

  const today = vnToday()
  await page.goto(`/admin/bao-cao?range=custom&from=${today}&to=${today}`)
  const nxt = page.getByRole('region', { name: 'Bảng nhập xuất tồn' })
  await nxt.getByRole('link', { name: sku, exact: true }).click()
  await expect(page).toHaveURL(/tab=the-kho/)
  expect(params(page.url())).toMatchObject({
    tab: 'the-kho',
    range: 'custom',
    from: today,
    to: today,
    product: String(product.id),
  })
  const card = page.getByRole('region', { name: 'Thẻ kho', exact: true })
  await expect(card).toContainText('Tồn đầu kỳ')
  await expect(page.getByRole('region', { name: 'Tổng của thẻ kho' })).toContainText('Tồn cuối kỳ')
  await expect(page.getByRole('link', { name: 'Tải Excel' })).toHaveAttribute(
    'href',
    `/api/stock-movements/reports/the-kho?from=${today}&to=${today}&product=${product.id}`,
  )
  await card.getByRole('link', { name: code, exact: true }).click()
  // Sổ kho mở đúng kỳ của thẻ kho (mặc định của Sổ kho là tháng này).
  await expect(page).toHaveURL(
    new RegExp(`/admin/kho/so-kho\\?code=${code}&range=custom&from=${today}&to=${today}$`),
  )

  // The picker: type the SKU, Enter opens that product's card.
  await page.goto('/admin/bao-cao?tab=the-kho')
  await expect(page.getByText('Chọn một sản phẩm để xem thẻ kho')).toBeVisible()
  const picker = page.getByRole('combobox', { name: 'Chọn sản phẩm xem thẻ kho' })
  await picker.fill(sku)
  await expect(page.getByRole('option', { name: new RegExp(sku) }).first()).toBeVisible()
  await picker.press('Enter')
  await expect(page).toHaveURL(new RegExp(`product=${product.id}`))
  await expect(page.getByRole('region', { name: 'Thẻ kho', exact: true })).toContainText(code)

  // Gross profit by day: a chart with its table, and the totals tiles.
  await page.goto(`/admin/bao-cao?tab=lai-gop&range=custom&from=${today}&to=${today}`)
  await expect(page.getByRole('region', { name: 'Bảng lãi gộp' })).toBeVisible()
  await expect(
    page.getByRole('group', { name: /Doanh thu chưa VAT và lãi gộp theo ngày/ }),
  ).toBeVisible()
  const asTable = page.locator('summary:visible', { hasText: 'Xem dạng bảng' })
  await expect(asTable).toHaveCount(1)
  await asTable.click()
  await expect(page.getByRole('region', { name: /dạng bảng$/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tổng của báo cáo' })).toContainText(
    'Lãi gộp sau hao hụt',
  )

  // Purchase invoices list this voucher.
  await page.goto(`/admin/bao-cao?tab=mua-vao&range=custom&from=${today}&to=${today}`)
  await expect(page.getByRole('region', { name: 'Bảng kê mua vào' })).toContainText(code)
  await expect(page.getByRole('region', { name: 'Tổng của bảng kê' })).toContainText('Số hóa đơn')
})

test('staff open the gross profit and purchase invoice tabs, each with its Excel link', async ({
  page,
}) => {
  await adminLogin(page)

  await page.goto('/admin/bao-cao?tab=lai-gop')
  await expect(page.getByRole('region', { name: 'Bảng lãi gộp' })).toBeVisible()
  const profit = page.getByRole('link', { name: 'Tải Excel' })
  await expect(profit).toHaveAttribute(
    'href',
    /^\/api\/stock-movements\/reports\/lai-gop\?.*group=day/,
  )
  expect((await page.request.get((await profit.getAttribute('href'))!)).status()).toBe(200)
  await page
    .getByRole('navigation', { name: 'Gộp lãi gộp theo' })
    .getByRole('link', { name: 'Tháng' })
    .click()
  await expect(page).toHaveURL(/group=month/)
  await expect(profit).toHaveAttribute('href', /group=month$/)

  await page.goto('/admin/bao-cao?tab=mua-vao')
  await expect(page.getByRole('region', { name: 'Bảng kê mua vào' })).toBeVisible()
  const invoices = page.getByRole('link', { name: 'Tải Excel' })
  await expect(invoices).toHaveAttribute(
    'href',
    /^\/api\/stock-movements\/reports\/bang-ke-mua-vao\?/,
  )
  const res = await page.request.get((await invoices.getAttribute('href'))!)
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('spreadsheetml.sheet')
})

test('a period with only a write-off still lists the losses; the stock card keeps 2-decimal unit costs', async ({
  page,
}) => {
  await adminLogin(page)
  const sku = `BC-XH-${RUN}`
  const product = await createDoc(page, 'products', {
    name: `Hàng xuất hủy e2e ${RUN}`,
    sku,
    price: 1500000,
    status: 'draft',
  })
  const supplier = await createDoc(page, 'suppliers', { name: `NCC xuất hủy ${RUN}` })
  // Backdated (an old period nobody else writes to): 1 @ 1.000.000 then 2 @ 1.000.001, so the moving average
  // is 1.000.000,67 and the write-off on the 15th goes out at that 2-decimal unit cost.
  const vouchers = [
    {
      type: 'purchase',
      supplier: supplier.id,
      docDate: '2025-06-10T12:00:00.000Z',
      lines: [{ product: product.id, qty: 1, unitCost: 1000000, vatRate: 8 }],
    },
    {
      type: 'purchase',
      supplier: supplier.id,
      docDate: '2025-06-12T12:00:00.000Z',
      lines: [{ product: product.id, qty: 2, unitCost: 1000001, vatRate: 8 }],
    },
    {
      type: 'write_off',
      reason: 'Vỡ khi vận chuyển',
      docDate: '2025-06-15T12:00:00.000Z',
      lines: [{ product: product.id, qty: 1 }],
    },
  ]
  for (const data of vouchers) {
    const v = await createDoc(page, 'inventory-vouchers', data)
    const posted = await page.request.post(`/api/inventory-vouchers/${v.id}/post`)
    expect(posted.ok(), await posted.text()).toBe(true)
  }

  await page.goto('/admin/bao-cao?tab=lai-gop&range=custom&from=2025-06-15&to=2025-06-15')
  await expect(page.getByRole('region', { name: 'Bảng lãi gộp' })).toContainText(
    'Không có đơn bán trong kỳ này.',
  )
  const losses = page.getByRole('region', { name: 'Hao hụt trong kỳ' })
  await expect(losses.getByRole('row', { name: /Trừ: xuất hủy/ })).toContainText('1.000.001₫')
  await expect(losses.getByRole('row', { name: /Lãi gộp sau hao hụt/ })).toContainText(
    '−1.000.001₫',
  )

  await page.goto(
    `/admin/bao-cao?tab=the-kho&range=custom&from=2025-06-15&to=2025-06-15&product=${product.id}`,
  )
  const card = page.getByRole('region', { name: 'Thẻ kho', exact: true })
  await expect(card.getByRole('row', { name: /Xuất hủy/ })).toContainText('1.000.000,67₫')
})

test('on a 390px phone no report tab scrolls the page sideways', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await adminLogin(page)
  for (const tab of ['nxt', 'the-kho', 'lai-gop', 'mua-vao']) {
    await page.goto(`/admin/bao-cao?tab=${tab}`)
    await expect(page.getByRole('heading', { level: 1, name: 'Báo cáo' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const { w, c } = await page.evaluate(() => ({
      w: document.documentElement.scrollWidth,
      c: document.documentElement.clientWidth,
    }))
    expect(w, tab).toBeLessThanOrEqual(c)
  }
})
