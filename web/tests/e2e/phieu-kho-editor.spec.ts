import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { adminLogin } from './admin'
import { one, shown } from './settled'

// Trình soạn và xem phiếu kho (T7): /admin/kho/phieu/moi?type=…, /admin/kho/phieu/:id.
const RUN = Date.now().toString(36)
let seq = 0
const SHOTS = process.env.T7_SHOTS ? '../docs/mock/quan-tri/shots' : null

async function getJson<T = Record<string, unknown>>(page: Page, url: string): Promise<T> {
  const res = await page.request.get(url)
  expect(res.ok(), `${url}: ${res.status()}`).toBe(true)
  return (await res.json()) as T
}

async function createDoc(page: Page, collection: string, data: Record<string, unknown>) {
  const res = await page.request.post(`/api/${collection}`, { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).doc as { id: number }
}

type P = { id: number; sku: string; name: string }

/** Sản phẩm nháp (trang khách không thấy), như kho.spec.ts. */
async function newProduct(page: Page, over: Record<string, unknown> = {}): Promise<P> {
  const n = seq++
  const sku = `T7-${RUN}-${n}`
  const name = `Hàng soạn phiếu ${RUN} số ${n}`
  const doc = await createDoc(page, 'products', { name, sku, price: 100000, status: 'draft', ...over })
  return { id: doc.id, sku, name }
}

let supplierId: number | null = null
const SUPPLIER = `NCC soạn phiếu ${RUN}`
async function supplier(page: Page) {
  supplierId ??= (await createDoc(page, 'suppliers', { name: SUPPLIER })).id
  return supplierId
}

/** Nhập `qty` chiếc giá `cost` qua phiếu nhập mua đã ghi sổ (REST + /post). */
async function stockUp(page: Page, productId: number, qty: number, cost: number) {
  const v = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: await supplier(page),
    lines: [{ product: productId, qty, unitCost: cost, vatRate: 8 }],
  })
  const res = await page.request.post(`/api/inventory-vouchers/${v.id}/post`)
  expect(res.ok(), await res.text()).toBe(true)
  return { id: v.id, code: ((await res.json()) as { code: string }).code }
}

const stockOf = async (page: Page, id: number) => (await getJson<{ stockQty: number }>(page, `/api/products/${id}?depth=0`)).stockQty

const lineRows = (page: Page) => page.getByRole('table', { name: 'Các dòng hàng của phiếu' }).locator('tbody tr[data-line]')
const addBox = (page: Page) => page.getByRole('combobox', { name: 'Thêm sản phẩm' })

async function addBySku(page: Page, sku: string) {
  await addBox(page).fill(sku)
  await expect(page.getByRole('option', { name: new RegExp(sku) }).first()).toBeVisible()
  await addBox(page).press('Enter')
}

/**
 * Mở trình soạn và đợi nội dung hiện hẳn: trong ~0,5s đầu React còn giữ bản dựng sẵn của server trong một khối ẩn
 * (Suspense đang chờ đưa vào chỗ), nên getByLabel/getByTestId sẽ thấy hai bản.
 */
async function open(page: Page, url: string) {
  await page.goto(url)
  await expect(page.locator('[hidden] [data-voucher-doc]')).toHaveCount(0)
  await expect(page.locator('[data-voucher-doc]')).toBeVisible()
}

const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

test('chưa đăng nhập: về trang đăng nhập, không thấy trình soạn và danh mục có giá vốn', async ({ page }) => {
  await page.goto('/admin/kho/phieu/moi?type=purchase')
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(addBox(page)).toHaveCount(0)
  expect((await page.request.get('/api/staff/products-index')).status()).toBe(401)
})

test('nhập mua bằng bàn phím, ghi sổ (bấm đúp chỉ một yêu cầu), hủy, chép', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  await supplier(page)

  await open(page, '/admin/kho/phieu/moi?type=purchase')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Phiếu nhập mua')
  // Mở phiếu thì con trỏ ở ô thêm sản phẩm.
  await expect(addBox(page)).toBeFocused()

  const sup = page.getByRole('combobox', { name: 'Nhà cung cấp' })
  await sup.fill(SUPPLIER)
  await expect(page.getByRole('option', { name: SUPPLIER })).toBeVisible()
  await sup.press('Enter')
  await expect(page.getByTestId('supplier-picked')).toHaveText(SUPPLIER)

  await addBox(page).click()
  await addBySku(page, p.sku)
  const qty = page.getByRole('textbox', { name: 'Số lượng dòng 1' })
  await expect(qty).toBeFocused()
  await page.keyboard.type('10')
  await page.keyboard.press('Enter')
  const cost = page.getByRole('textbox', { name: 'Đơn giá dòng 1' })
  await expect(cost).toBeFocused()
  await page.keyboard.type('620000')
  await page.keyboard.press('Enter')
  await expect(addBox(page)).toBeFocused()
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first()).toContainText(/6\.200\.000\s?₫/)
  await expect(page.getByRole('button', { name: 'Ghi sổ', exact: true })).toBeDisabled()
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t7-nm-nhap-1440.png`, fullPage: true })

  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await page.waitForURL(/\/admin\/kho\/phieu\/\d+$/)
  const id = Number(page.url().match(/(\d+)$/)![1])
  await expect(page.getByText(/Đã lưu lúc/)).toBeVisible()
  const saved = await getJson<{ status: string; lines: { vatRate: number }[]; amount: number; vatAmount: number; total: number; supplier: number }>(page, `/api/inventory-vouchers/${id}?depth=0`)
  expect(saved).toMatchObject({ status: 'draft', supplier: supplierId, amount: 6200000 })
  // Thuế suất để "Mặc định": server điền theo bảng thuế suất; màn hình hiện số server tính sau khi lưu.
  expect(saved.vatAmount).toBe(Math.round((6200000 * saved.lines[0].vatRate) / 100))
  await expect(page.getByText(new RegExp(`${saved.total.toLocaleString('de-DE')}\\s?₫`)).first()).toBeVisible()
  expect(saved.lines).toHaveLength(1)

  const before = await stockOf(page, p.id)
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/inventory-vouchers\/\d+\/post$/.test(r.url())) posts.push(r.url())
  })
  await page.getByRole('button', { name: 'Ghi sổ', exact: true }).click()
  const dlg = page.getByRole('dialog', { name: /Ghi sổ phiếu nhập mua/ })
  await expect(dlg.getByText('Tồn tăng 10 chiếc', { exact: false })).toBeVisible()
  if (SHOTS) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${SHOTS}/t7-hop-thoai-ghi-so-1440.png` }))
  await dlg.getByRole('button', { name: 'Ghi sổ', exact: true }).dblclick()
  await expect(shown(page.getByTestId('voucher-stamp'))).toHaveText('Đã ghi sổ')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Phiếu nhập mua NM-\d{4}-\d{4}$/)
  const code = (await page.getByRole('heading', { level: 1 }).textContent())!.replace('Phiếu nhập mua ', '')
  expect(code).toMatch(/^NM-\d{4}-\d{4}$/)
  await expect(page.getByRole('status').filter({ hasText: `Đã ghi sổ ${code}` })).toBeVisible()
  expect(posts).toHaveLength(1)
  expect(await stockOf(page, p.id)).toBe(before + 10)
  // Chỉ đọc: lịch sử và dòng sổ kho của phiếu.
  await expect(page.getByRole('heading', { name: 'Lịch sử' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Dòng sổ kho của phiếu' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'In' })).toHaveAttribute('href', `/nhanh/in/phieu/${id}`)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t7-nm-da-ghi-so-1440.png`, fullPage: true })

  // Hủy: cần lý do.
  await page.getByRole('button', { name: 'Hủy phiếu' }).click()
  const cancel = page.getByRole('dialog', { name: /Hủy phiếu/ })
  await cancel.getByRole('button', { name: 'Xác nhận hủy' }).click()
  await expect(cancel.getByText('Cần lý do hủy phiếu')).toBeVisible()
  await cancel.getByLabel('Lý do hủy').fill('Nhập nhầm đơn giá')
  await cancel.getByRole('button', { name: 'Xác nhận hủy' }).click()
  await expect(shown(page.getByTestId('voucher-stamp'))).toHaveText('Đã hủy')
  await expect(page.getByText('Nhập nhầm đơn giá').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hủy phiếu' })).toHaveCount(0)
  expect(await stockOf(page, p.id)).toBe(before)

  // Chép thành phiếu nháp mới có cùng dòng.
  await page.getByRole('button', { name: 'Chép thành phiếu mới' }).click()
  await page.waitForURL((u) => /\/admin\/kho\/phieu\/\d+$/.test(u.pathname) && !u.pathname.endsWith(`/${id}`))
  await expect(shown(page.getByTestId('voucher-stamp'))).toHaveText('Nháp')
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first()).toContainText(p.sku)
  await expect(page.getByRole('textbox', { name: 'Số lượng dòng 1' })).toHaveValue('10')
})

test('dán từ Excel: xem trước số dòng thêm và dòng lỗi, rồi thêm', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const a = await newProduct(page)
  const b = await newProduct(page)
  await open(page, '/admin/kho/phieu/moi?type=purchase')
  await page.getByRole('button', { name: 'Dán từ Excel' }).click()
  const dlg = page.getByRole('dialog', { name: 'Dán từ Excel' })
  await dlg.getByRole('textbox', { name: 'Nội dung dán từ Excel' }).fill(`Mã SKU\tSố lượng\tĐơn giá\n${a.sku}\t2\t1.200.000\nKHONG-CO-${RUN}\t1\t5\n  ${b.sku} \t3\t200000`)
  await expect(dlg.getByText('Thêm 2 dòng, 1 dòng lỗi')).toBeVisible()
  await expect(dlg.getByText(`Không tìm thấy SKU KHONG-CO-${RUN}`)).toBeVisible()
  await dlg.getByRole('button', { name: 'Thêm 2 dòng' }).click()
  await expect(dlg).toBeHidden()
  await expect(lineRows(page)).toHaveCount(2)
  await expect(page.getByRole('textbox', { name: 'Đơn giá dòng 1' })).toHaveValue('1.200.000')
  await expect(page.getByRole('textbox', { name: 'Số lượng dòng 2' })).toHaveValue('3')
})

test('kiểm kê: chênh lệch, tab đếm, mã chưa đếm thành dòng phiếu, nhắc khi ghi sổ', async ({ page }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const a = await newProduct(page)
  const c = await newProduct(page)
  const d = await newProduct(page)
  await stockUp(page, a.id, 10, 50000)
  await stockUp(page, c.id, 5, 40000)
  await stockUp(page, d.id, 2, 30000)

  await open(page, '/admin/kho/phieu/moi?type=stocktake')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Phiếu kiểm kê')
  await addBySku(page, a.sku)
  const count = page.getByRole('textbox', { name: 'Thực đếm dòng 1' })
  await count.fill('7')
  const row = lineRows(page).first()
  await expect(row.getByTestId('diff')).toHaveText('−3')
  await expect(row).toContainText('Thiếu')
  await expect(row).toContainText(/−150\.000\s?₫/)

  const tabs = page.getByRole('tablist', { name: 'Lọc dòng kiểm kê' })
  await expect(tabs.getByRole('tab', { name: /^Thiếu/ })).toHaveText(/Thiếu\s*1/)
  await expect(tabs.getByRole('tab', { name: /^Thừa/ })).toHaveText(/Thừa\s*0/)
  await tabs.getByRole('tab', { name: /^Chưa đếm/ }).click()
  await page.getByRole('searchbox', { name: 'Tìm trong phiếu' }).fill(c.sku)
  const uncountedRow = page.getByRole('row').filter({ hasText: c.sku })
  await expect(uncountedRow).toHaveCount(1)
  await uncountedRow.getByRole('textbox', { name: `Thực đếm ${c.sku}` }).fill('5')
  await uncountedRow.getByRole('textbox', { name: `Thực đếm ${c.sku}` }).press('Enter')
  await expect(page.getByRole('row').filter({ hasText: c.sku })).toHaveCount(0)
  await page.getByRole('searchbox', { name: 'Tìm trong phiếu' }).fill('')
  await tabs.getByRole('tab', { name: /^Tất cả/ }).click()
  await expect(lineRows(page)).toHaveCount(2)
  await expect(lineRows(page).filter({ hasText: c.sku })).toContainText('Khớp')
  await expect(tabs.getByRole('tab', { name: /^Khớp/ })).toHaveText(/Khớp\s*1/)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t7-kk-lech-1440.png`, fullPage: true })

  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await page.waitForURL(/\/admin\/kho\/phieu\/\d+$/)
  await page.getByRole('button', { name: 'Ghi sổ', exact: true }).click()
  const dlg = page.getByRole('dialog', { name: /Ghi sổ phiếu kiểm kê/ })
  await expect(dlg.getByText(/Còn \d[\d.]* mã có tồn chưa đếm\. Các mã này giữ nguyên tồn\./)).toBeVisible()
  await expect(dlg.getByText(/giảm 3 chiếc/)).toBeVisible()
  if (SHOTS) await page.waitForTimeout(400).then(() => page.screenshot({ path: `${SHOTS}/t7-kk-hop-thoai-ghi-so-1440.png` }))
  await dlg.getByRole('button', { name: 'Để sau' }).click()
  await expect(dlg).toBeHidden()
})

test('kiểm kê, tab Khớp: gõ 14 trên mã tồn 15 giữ đủ số và dòng ở lại tới khi đổi tab', async ({ page }) => {
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const a = await newProduct(page)
  await stockUp(page, a.id, 15, 50000)

  await open(page, '/admin/kho/phieu/moi?type=stocktake')
  await addBySku(page, a.sku)
  const count = page.getByRole('textbox', { name: 'Thực đếm dòng 1' })
  await count.fill('15')
  const tabs = page.getByRole('tablist', { name: 'Lọc dòng kiểm kê' })
  await tabs.getByRole('tab', { name: /^Khớp/ }).click()
  await expect(lineRows(page)).toHaveCount(1)

  // Đếm lại: chọn hết rồi gõ từng chữ số như người dùng. Sau "1" dòng đã lệch nhóm nhưng phải còn trên lưới.
  await count.focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.type('1')
  await expect(count).toBeFocused()
  await page.keyboard.type('4')
  await expect(count).toHaveValue('14')
  await expect(count).toBeFocused()
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first().getByTestId('diff')).toHaveText('−1')
  // Số trên tab đếm theo số mới.
  await expect(tabs.getByRole('tab', { name: /^Khớp/ })).toHaveText(/Khớp\s*0/)
  await expect(tabs.getByRole('tab', { name: /^Thiếu/ })).toHaveText(/Thiếu\s*1/)

  // Đổi tab thì lọc lại theo số mới.
  await tabs.getByRole('tab', { name: /^Thiếu/ }).click()
  await expect(lineRows(page)).toHaveCount(1)
  await tabs.getByRole('tab', { name: /^Khớp/ }).click()
  await expect(lineRows(page)).toHaveCount(0)

  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await page.waitForURL(/\/admin\/kho\/phieu\/\d+$/)
  const id = Number(page.url().match(/(\d+)$/)![1])
  const saved = await getJson<{ lines: { qty: number }[] }>(page, `/api/inventory-vouchers/${id}?depth=0`)
  expect(saved.lines.map((l) => l.qty)).toEqual([14])
})

const UNSAVED = 'Phiếu có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?'

test('có thay đổi chưa lưu: chọn trong bảng lệnh Ctrl+K thì hỏi; ở lại giữ dữ liệu, đồng ý thì đi', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  await open(page, '/admin/kho/phieu/moi?type=write_off')
  await addBySku(page, p.sku)
  await expect(lineRows(page)).toHaveCount(1)

  const palette = page.getByRole('dialog', { name: 'Bảng lệnh' })
  const pickLedger = async () => {
    await page.keyboard.press('Control+k')
    await expect(palette).toBeVisible()
    await palette.getByRole('combobox').fill('Sổ kho')
    await palette.getByRole('option').filter({ hasText: 'Sổ kho' }).first().click()
  }

  // Ở lại: trang và dòng phiếu giữ nguyên.
  const asked: string[] = []
  page.once('dialog', (d) => {
    asked.push(d.message())
    void d.dismiss()
  })
  await pickLedger()
  await expect.poll(() => asked).toEqual([UNSAVED])
  await expect(palette).toBeHidden()
  await expect(page).toHaveURL(/\/admin\/kho\/phieu\/moi\?type=write_off$/)
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first()).toContainText(p.sku)

  // Đồng ý: tới Sổ kho; Back một lần là về trình soạn (không có mục lịch sử thừa).
  page.once('dialog', (d) => void d.accept())
  await pickLedger()
  await expect(page).toHaveURL(/\/admin\/kho\/so-kho$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/admin\/kho\/phieu\/moi\?type=write_off$/)
})

test('có thay đổi chưa lưu: bấm Back trong quản trị thì hỏi; ở lại giữ dữ liệu, đồng ý thì về trang trước', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  // Vào trình soạn bằng menu "Tạo phiếu" (điều hướng trong trang, như người dùng): Back là lượt lùi trong cùng tài liệu.
  await page.goto('/admin/kho/phieu')
  await page.getByRole('button', { name: 'Tạo phiếu' }).click()
  await page.getByRole('menu', { name: 'Tạo phiếu' }).getByRole('menuitem', { name: /Xuất hủy/ }).click()
  await page.waitForURL(/\/admin\/kho\/phieu\/moi\?type=write_off$/)
  await expect(page.locator('[data-voucher-doc]')).toBeVisible()
  await addBySku(page, p.sku)
  await expect(lineRows(page)).toHaveCount(1)

  // Ở lại: lượt lùi bị hủy, URL và dòng phiếu giữ nguyên.
  const asked: string[] = []
  page.once('dialog', (d) => {
    asked.push(d.message())
    void d.dismiss()
  })
  void page.goBack().catch(() => {})
  await expect.poll(() => asked).toEqual([UNSAVED])
  await expect(page).toHaveURL(/\/admin\/kho\/phieu\/moi\?type=write_off$/)
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first()).toContainText(p.sku)

  // Đồng ý: về danh sách phiếu.
  page.once('dialog', (d) => void d.accept())
  await page.goBack()
  await expect(page).toHaveURL(/\/admin\/kho\/phieu$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Phiếu kho' })).toBeVisible()
})

test('chưa có dòng nào: Lưu nháp mờ và nói lý do', async ({ page }) => {
  await adminLogin(page)
  await open(page, '/admin/kho/phieu/moi?type=write_off')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Phiếu xuất hủy')
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()
  await expect(page.getByText('Phiếu chưa có dòng nào').first()).toBeVisible()
})

test('phím tắt: Ctrl+S lưu nháp, F3 về ô thêm sản phẩm', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  await open(page, '/admin/kho/phieu/moi?type=write_off')
  await addBySku(page, p.sku)
  await page.getByLabel('Lý do xuất hủy').fill('Hàng vỡ khi vận chuyển')
  await page.keyboard.press('Control+s')
  await page.waitForURL(/\/admin\/kho\/phieu\/\d+$/)
  await expect(page.getByText(/Đã lưu lúc/)).toBeVisible()
  const id = Number(page.url().match(/(\d+)$/)![1])
  expect((await getJson<{ reason: string }>(page, `/api/inventory-vouchers/${id}?depth=0`)).reason).toBe('Hàng vỡ khi vận chuyển')
  await page.getByLabel('Lý do xuất hủy').focus()
  await page.keyboard.press('F3')
  await expect(addBox(page)).toBeFocused()
})

test('chọn sẵn mã từ Tồn kho (?products=): số lượng trống, đơn giá là giá nhập gần nhất', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const a = await newProduct(page, { vatRate: 10 })
  const b = await newProduct(page)
  await stockUp(page, a.id, 1, 345000)
  await open(page, `/admin/kho/phieu/moi?type=purchase&products=${a.id},abc,${b.id},999999999,${a.id}`)
  await expect(lineRows(page)).toHaveCount(2)
  await expect(page.getByRole('textbox', { name: 'Số lượng dòng 1' })).toHaveValue('')
  await expect(page.getByRole('textbox', { name: 'Số lượng dòng 2' })).toHaveValue('')
  await expect(page.getByRole('textbox', { name: 'Đơn giá dòng 1' })).toHaveValue('345.000')
  await expect(page.getByRole('combobox', { name: 'Thuế suất dòng 1' })).toHaveValue('10')
  await expect(page.getByText('Nhập số lượng').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lưu nháp' })).toBeDisabled()

  await open(page, `/admin/kho/phieu/moi?type=stocktake&products=${a.id}`)
  await expect(lineRows(page)).toHaveCount(1)
  await expect(page.getByRole('textbox', { name: 'Thực đếm dòng 1' })).toHaveValue('')
})

test('Review Focus 1: phiếu tồn đầu kỳ 1.100 dòng mở được, tìm được, lưu không mất dòng', async ({ page }) => {
  test.setTimeout(300_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const tag = `DK${RUN}`
  const ids: number[] = new Array(1100)
  for (let start = 0; start < 1100; start += 20) {
    await Promise.all(
      Array.from({ length: Math.min(20, 1100 - start) }, async (_, k) => {
        const i = start + k
        const doc = await createDoc(page, 'products', { name: `Tồn đầu kỳ ${tag} ${i}`, sku: `${tag}-${String(i).padStart(4, '0')}`, price: 1000, status: 'draft' })
        ids[i] = doc.id
      }),
    )
  }
  const v = await createDoc(page, 'inventory-vouchers', {
    type: 'opening',
    lines: ids.map((product, i) => ({ product, qty: (i % 9) + 1, unitCost: 1000 + i })),
  })
  try {
    await checkLongVoucher(page, v.id, tag, ids)
  } finally {
    // Dọn phiếu nháp và 1.100 sản phẩm: để lại thì CSDL kiểm thử phình ra và test int xuất Excel sản phẩm chạy quá giờ.
    await page.request.delete(`/api/inventory-vouchers/${v.id}`)
    for (let start = 0; start < ids.length; start += 100) {
      const res = await page.request.delete(`/api/products?where[id][in]=${ids.slice(start, start + 100).join(',')}&limit=100`)
      expect(res.ok(), await res.text()).toBe(true)
    }
  }
})

async function checkLongVoucher(page: Page, id: number, tag: string, ids: number[]) {
  await open(page, `/admin/kho/phieu/${id}`)
  await expect(page.getByText('1.100 dòng').first()).toBeVisible({ timeout: 20_000 })
  await expect(lineRows(page)).toHaveCount(100)
  await expect(page.getByText('Trang 1 / 11')).toBeVisible()
  const target = `${tag}-0777`
  await page.getByRole('searchbox', { name: 'Tìm trong phiếu' }).fill(target)
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first()).toContainText(target)
  const q = lineRows(page).first().getByRole('textbox', { name: /^Số lượng dòng 778$/ })
  await q.fill('42')
  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await expect(page.getByText(/Đã lưu lúc/)).toBeVisible({ timeout: 30_000 })
  const saved = await getJson<{ lines: { product: number; qty: number }[] }>(page, `/api/inventory-vouchers/${id}?depth=0`)
  expect(saved.lines.length).toBe(1100)
  expect(saved.lines[777]).toMatchObject({ product: ids[777], qty: 42 })
  expect(saved.lines[778].qty).toBe((778 % 9) + 1)
}

test('Review Focus 3: phiếu đã ghi sổ ở tab khác thì Lưu nháp báo rõ và giữ số đang gõ', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  const v = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: await supplier(page),
    lines: [{ product: p.id, qty: 2, unitCost: 1000, vatRate: 8 }],
  })
  const b = await context.newPage()
  await b.setViewportSize({ width: 1440, height: 900 })
  await open(page, `/admin/kho/phieu/${v.id}`)
  await open(b, `/admin/kho/phieu/${v.id}`)

  await page.getByRole('button', { name: 'Ghi sổ', exact: true }).click()
  await page.getByRole('dialog', { name: /Ghi sổ/ }).getByRole('button', { name: 'Ghi sổ', exact: true }).click()
  await expect(shown(page.getByTestId('voucher-stamp'))).toHaveText('Đã ghi sổ')

  const q = b.getByRole('textbox', { name: 'Số lượng dòng 1' })
  await q.fill('5')
  await b.getByRole('button', { name: 'Lưu nháp' }).click()
  await expect(b.getByText('Phiếu này đã được ghi sổ ở nơi khác. Tải lại để xem.')).toBeVisible()
  await expect(q).toHaveValue('5')
  await expect(b.getByTestId('voucher-stamp')).toHaveText(['Nháp'])
  await b.close()
})

test('điện thoại 390px: không cuộn ngang, thanh đáy có Lưu nháp và Ghi sổ', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await adminLogin(page)
  const p = await newProduct(page, { name: `Tên sản phẩm rất dài để thử xuống dòng trên điện thoại ${RUN} Logitech G304 Lightspeed Wireless` })
  const v = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: await supplier(page),
    lines: [{ product: p.id, qty: 2, unitCost: 1000, vatRate: 8 }],
  })
  await open(page, `/admin/kho/phieu/${v.id}`)
  await expect(lineRows(page)).toHaveCount(1)
  const bar = await one(page.getByTestId('edit-bar'))
  await expect(bar).toBeVisible()
  await expect(bar.getByRole('button', { name: 'Lưu nháp' })).toBeVisible()
  await expect(bar.getByRole('button', { name: 'Ghi sổ' })).toBeVisible()
  await noHorizontalScroll(page)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/t7-nm-nhap-390.png` })
  await open(page, '/admin/kho/phieu/moi?type=stocktake')
  await noHorizontalScroll(page)
  await page.request.delete(`/api/inventory-vouchers/${v.id}`)
})

test('không vi phạm khả năng truy cập mức nghiêm trọng (soạn và chỉ đọc)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  const v = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: await supplier(page),
    lines: [{ product: p.id, qty: 2, unitCost: 1000, vatRate: 8 }],
  })
  const bad = async () =>
    (await new AxeBuilder({ page }).include('[data-voucher-doc]').analyze()).violations
      .filter((x) => x.impact === 'serious' || x.impact === 'critical')
      .map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  await open(page, `/admin/kho/phieu/${v.id}`)
  await expect(lineRows(page)).toHaveCount(1)
  expect(await bad()).toEqual([])
  const res = await page.request.post(`/api/inventory-vouchers/${v.id}/post`)
  expect(res.ok()).toBe(true)
  await open(page, `/admin/kho/phieu/${v.id}`)
  await expect(page.getByTestId('voucher-stamp')).toHaveText(['Đã ghi sổ'])
  expect(await bad()).toEqual([])
  if (SHOTS) {
    await page.setViewportSize({ width: 390, height: 844 })
    await open(page, `/admin/kho/phieu/${v.id}`)
    await page.screenshot({ path: `${SHOTS}/t7-nm-da-ghi-so-390.png`, fullPage: true })
  }
})

test('không tìm thấy phiếu và loại phiếu lạ: báo rõ, không lỗi', async ({ page }) => {
  await adminLogin(page)
  await page.goto('/admin/kho/phieu/999999999')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Không tìm thấy phiếu')
  await page.goto('/admin/kho/phieu/moi?type=abc')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tạo phiếu kho')
  await expect(page.getByRole('link', { name: /Nhập mua/ })).toHaveAttribute('href', '/admin/kho/phieu/moi?type=purchase')
})

test('kiểm kê, mã chưa đếm: rời ô bằng chuột thì ghi số nhưng không dời tiêu điểm sang mã khác', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const tag = `KKBLUR${RUN}`
  const ps = [await newProduct(page, { name: `${tag} một` }), await newProduct(page, { name: `${tag} hai` }), await newProduct(page, { name: `${tag} ba` })]
  for (const p of ps) await stockUp(page, p.id, 3, 1000)

  await open(page, '/admin/kho/phieu/moi?type=stocktake')
  await page.getByRole('tablist', { name: 'Lọc dòng kiểm kê' }).getByRole('tab', { name: /^Chưa đếm/ }).click()
  const search = page.getByRole('searchbox', { name: 'Tìm trong phiếu' })
  await search.fill(tag)
  const count = (p: P) => page.getByRole('textbox', { name: `Thực đếm ${p.sku}` })
  await expect(count(ps[0])).toBeVisible()
  await expect(count(ps[2])).toBeVisible()
  await count(ps[1]).fill('4')
  await search.click()
  await expect(search).toBeFocused()
  // Mã ở giữa đã thành dòng phiếu (rời khỏi tab Chưa đếm); hai mã kia không có số nào.
  await expect(count(ps[1])).toHaveCount(0)
  await expect(count(ps[0])).toHaveValue('')
  await expect(count(ps[2])).toHaveValue('')
  await page.keyboard.type('x')
  await expect(search).toHaveValue(`${tag}x`)
  // Chữ gõ tiếp vào ô tìm (không lọt sang ô đếm); xóa chữ thừa để thấy lại các mã.
  await page.keyboard.press('Backspace')
  await expect(search).toHaveValue(tag)
  await expect(count(ps[0])).toHaveValue('')
  await expect(count(ps[2])).toHaveValue('')
  await search.fill('')
  await page.getByRole('tab', { name: /^Tất cả/ }).click()
  await expect(lineRows(page)).toHaveCount(1)
  await expect(page.getByRole('textbox', { name: 'Thực đếm dòng 1' })).toHaveValue('4')

  // Enter thì sang mã kế tiếp để đếm liền tay.
  await page.getByRole('tab', { name: /^Chưa đếm/ }).click()
  await search.fill(tag)
  await count(ps[0]).fill('2')
  await count(ps[0]).press('Enter')
  await expect(count(ps[2])).toBeFocused()
})

test('trả nhà cung cấp: chọn phiếu nhập gốc, lấy dòng (mã và đơn giá, số lượng trống)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  const src = await stockUp(page, p.id, 5, 123000)
  await open(page, '/admin/kho/phieu/moi?type=purchase_return')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Phiếu trả nhà cung cấp')
  const picker = page.getByRole('combobox', { name: 'Phiếu nhập gốc' })
  await picker.fill(src.code)
  await page.getByRole('option', { name: new RegExp(src.code) }).click()
  await page.getByRole('button', { name: 'Lấy dòng từ phiếu gốc' }).click()
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first()).toContainText(p.sku)
  await expect(page.getByRole('textbox', { name: 'Đơn giá dòng 1' })).toHaveValue('123.000')
  await expect(page.getByRole('textbox', { name: 'Số lượng dòng 1' })).toHaveValue('')
})

test('khách trả hàng: chọn đơn gốc thì ô thêm chỉ gợi ý mã của đơn, kèm số đã bán; lỗi tải danh sách có nút thử lại', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const a = await newProduct(page)
  const b = await newProduct(page)
  const c = await newProduct(page)
  const order = (await createDoc(page, 'orders', {
    source: 'store',
    status: 'confirmed',
    customerName: `Khách trả ${RUN}`,
    payment: 'cod',
    lines: [
      { product: a.id, nameSnapshot: a.name, unitPrice: 1000, qty: 2 },
      { product: b.id, nameSnapshot: b.name, unitPrice: 1000, qty: 1 },
    ],
  })) as { id: number; code?: string }
  const code = order.code ?? (await getJson<{ code: string }>(page, `/api/orders/${order.id}?depth=0`)).code

  await open(page, '/admin/kho/phieu/moi?type=customer_return')
  const picker = page.getByRole('combobox', { name: 'Đơn hàng gốc' })
  // Lỗi tải: báo rõ, không giả là "không có mục nào khớp"; Thử lại thì tải lại.
  const fail = (u: URL) => u.pathname === '/api/orders'
  await page.route(fail, (route) => route.fulfill({ status: 500, body: '{}' }))
  await picker.fill(code)
  await expect(page.getByRole('alert').filter({ hasText: 'Không tải được danh sách. Thử lại.' })).toBeVisible()
  await expect(page.getByText('Không có mục nào khớp')).toHaveCount(0)
  await page.unroute(fail)
  await page.getByRole('button', { name: 'Thử lại' }).click()
  await page.getByRole('option', { name: new RegExp(code) }).click()

  await addBox(page).fill(c.sku)
  await expect(page.getByRole('option', { name: new RegExp(c.sku) })).toHaveCount(0)
  await addBox(page).fill(a.sku)
  const opt = page.getByRole('option', { name: new RegExp(a.sku) })
  await expect(opt).toContainText('Đã bán 2')
  await addBox(page).press('Enter')
  await expect(lineRows(page)).toHaveCount(1)
  await expect(lineRows(page).first()).toContainText('Đã bán 2 trên đơn gốc')
})

test('xóa phiếu nháp: hỏi lại, xóa, về danh sách có thông báo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  await open(page, '/admin/kho/phieu/moi?type=write_off')
  // Phiếu chưa lưu thì chưa có gì để xóa.
  await expect(page.getByRole('button', { name: 'Xóa phiếu nháp' })).toHaveCount(0)
  await addBySku(page, p.sku)
  await (await one(page.getByLabel('Lý do xuất hủy'))).fill('Thử xóa')
  await page.getByRole('button', { name: 'Lưu nháp' }).click()
  await page.waitForURL(/\/admin\/kho\/phieu\/\d+$/)
  const id = Number(new URL(page.url()).pathname.match(/(\d+)$/)![1])

  await page.getByRole('button', { name: 'Xóa phiếu nháp' }).click()
  const dlg = page.getByRole('dialog', { name: 'Xóa phiếu nháp này?' })
  await expect(dlg.getByText('Không hoàn tác được.', { exact: false })).toBeVisible()
  await dlg.getByRole('button', { name: 'Giữ phiếu' }).click()
  await expect(dlg).toBeHidden()
  expect((await page.request.get(`/api/inventory-vouchers/${id}?depth=0`)).ok()).toBe(true)

  await page.getByRole('button', { name: 'Xóa phiếu nháp' }).click()
  await dlg.getByRole('button', { name: 'Xóa phiếu' }).click()
  await page.waitForURL(/\/admin\/kho\/phieu\?da-xoa=1$/)
  await expect(page.getByRole('status').filter({ hasText: 'Đã xóa phiếu nháp.' })).toBeVisible()
  expect((await page.request.get(`/api/inventory-vouchers/${id}?depth=0`)).status()).toBe(404)
})

test('ghi sổ bị server từ chối: hộp thoại hiện nguyên văn lời báo, nút bấm lại được', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await newProduct(page)
  const v = await createDoc(page, 'inventory-vouchers', {
    type: 'purchase',
    supplier: await supplier(page),
    lines: [{ product: p.id, qty: 1, unitCost: 1000, vatRate: 8 }],
  })
  const msg = 'Ngày chứng từ nằm trong kỳ đã khóa sổ (đến 30/11/2026)'
  await page.route(`**/api/inventory-vouchers/${v.id}/post`, (route) => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: msg }) }))
  await open(page, `/admin/kho/phieu/${v.id}`)
  await page.getByRole('button', { name: 'Ghi sổ', exact: true }).click()
  const dlg = page.getByRole('dialog', { name: /Ghi sổ/ })
  const confirm = dlg.getByRole('button', { name: 'Ghi sổ', exact: true })
  await confirm.click()
  await expect(dlg.getByRole('alert').filter({ hasText: msg })).toHaveText(msg)
  await expect(confirm).toBeEnabled()
  await expect(page.getByTestId('voucher-stamp')).toHaveText(['Nháp'])
})
