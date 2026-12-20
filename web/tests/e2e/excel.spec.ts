import ExcelJS from 'exceljs'
import { expect, test, type Locator, type Page } from '@playwright/test'

import { EXCEL_COLUMNS } from '../../src/lib/excel/rowToProduct'

// Màn hình Nhập / xuất Excel (T11): xem trước rồi mới áp dụng, phiếu nháp DK/KK, bảng lỗi theo dòng.
const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

async function adminLogin(page: Page) {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
}

async function workbook(header: readonly string[], rows: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('S')
  ws.addRow([...header])
  rows.forEach((r) => ws.addRow(r))
  return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer)
}

/** Thả file vào vùng thả như kéo từ máy: dragenter rồi drop, kèm DataTransfer có file. */
async function dropFile(page: Page, zone: Locator, name: string, buf: Buffer) {
  const dataTransfer = await page.evaluateHandle(
    ({ b64, name, type }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
      const dt = new DataTransfer()
      dt.items.add(new File([bytes], name, { type }))
      return dt
    },
    { b64: buf.toString('base64'), name, type: XLSX },
  )
  await zone.dispatchEvent('dragenter', { dataTransfer })
  await zone.dispatchEvent('dragover', { dataTransfer })
  await zone.dispatchEvent('drop', { dataTransfer })
}

async function createProduct(page: Page, data: Record<string, unknown>) {
  const res = await page.request.post('/api/products', { data })
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).doc as { id: number; sku: string }
}

const priceOf = async (page: Page, id: number) =>
  (await (await page.request.get(`/api/products/${id}?depth=0`)).json()).price as number

test('chưa đăng nhập: /admin/excel về trang đăng nhập, không thấy gì của màn hình', async ({ page }) => {
  await page.goto('/admin/excel')
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.getByRole('heading', { name: 'Sản phẩm' })).toHaveCount(0)
  await expect(page.getByText('Tải file sản phẩm')).toHaveCount(0)
})

test('/nhanh/excel chuyển tới /admin/excel, giữ nguyên query', async ({ page }) => {
  await adminLogin(page)
  // Chuyển ở server (next.config redirects), không phải trang trung gian có khung trang khách.
  const res = await page.request.get('/nhanh/excel?tu=menu', { maxRedirects: 0 })
  expect(res.status()).toBe(307)
  expect(res.headers().location).toMatch(/^(https?:\/\/[^/]+)?\/admin\/excel\?tu=menu$/)
  // Tham số lặp vẫn giữ đủ, đúng thứ tự.
  const rep = await page.request.get('/nhanh/excel?a=1&a=2', { maxRedirects: 0 })
  expect(rep.status()).toBe(307)
  expect(rep.headers().location).toMatch(/^(https?:\/\/[^/]+)?\/admin\/excel\?a=1&a=2$/)
  await page.goto('/nhanh/excel')
  await expect(page).toHaveURL(/\/admin\/excel$/)
  await page.goto('/nhanh/excel?tu=menu')
  await expect(page).toHaveURL(/\/admin\/excel\?tu=menu$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nhập / xuất Excel')
})

test('Sản phẩm: thả file thì xem trước, chưa ghi gì; bấm Áp dụng mới cập nhật', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const p = await createProduct(page, { name: `Excel e2e ${RUN}`, sku: `XL-E2E-${RUN}`, price: 1000000, stockQty: 0, status: 'draft' })

  await page.goto('/admin/excel')
  const card = page.getByRole('region', { name: 'Sản phẩm', exact: true })
  await expect(card.getByRole('link', { name: 'Tải file sản phẩm' })).toHaveAttribute('href', '/api/products/export')

  const file = await workbook(EXCEL_COLUMNS, [[p.sku, null, null, null, 1200000, null, null, null, null, null]])
  await dropFile(page, card.getByTestId('drop-zone'), 'san-pham.xlsx', file)

  const result = page.getByRole('region', { name: /Kết quả · Sản phẩm/ })
  await expect(result.getByText('Sẽ cập nhật 1 mã, tạo mới 0 mã')).toBeVisible()
  const apply = result.getByRole('button', { name: 'Áp dụng' })
  await expect(apply).toBeEnabled()
  // Xem trước không ghi gì.
  expect(await priceOf(page, p.id)).toBe(1000000)

  await apply.click()
  await expect(result.getByText('Đã cập nhật 1 mã')).toBeVisible()
  await expect(result.getByRole('button', { name: 'Áp dụng' })).toHaveCount(0)
  expect(await priceOf(page, p.id)).toBe(1200000)

  // Bỏ: xóa kết quả.
  await dropFile(page, card.getByTestId('drop-zone'), 'san-pham.xlsx', file)
  await expect(result.getByText('Sẽ cập nhật 1 mã, tạo mới 0 mã')).toBeVisible()
  await result.getByRole('button', { name: 'Bỏ' }).click()
  await expect(result).toHaveCount(0)
})

test('Sản phẩm: dòng lỗi hiện thành bảng Dòng / Lỗi, không có gì để áp dụng thì nút Áp dụng khóa', async ({ page }) => {
  await adminLogin(page)
  await page.goto('/admin/excel')
  const card = page.getByRole('region', { name: 'Sản phẩm', exact: true })
  const file = await workbook(EXCEL_COLUMNS, [[`KHONG-CO-${RUN}`, 'Không có', null, null, 1000, null, null, null, null, null]])
  await card.getByLabel('Chọn file Excel: Sản phẩm').setInputFiles({ name: 'loi.xlsx', mimeType: XLSX, buffer: file })
  const result = page.getByRole('region', { name: /Kết quả · Sản phẩm/ })
  await expect(result.getByText('Sẽ cập nhật 0 mã, tạo mới 0 mã, 1 dòng lỗi')).toBeVisible()
  await expect(result.getByRole('button', { name: 'Áp dụng' })).toBeDisabled()
  await expect(result.getByRole('columnheader', { name: 'Dòng' })).toBeVisible()
  await expect(result.getByRole('cell', { name: `Không tìm thấy SKU KHONG-CO-${RUN} (bật "Tạo mới nếu chưa có" để tạo)` })).toBeVisible()
  await expect(result.getByRole('button', { name: 'Chép danh sách lỗi' })).toBeVisible()
})

test('Kiểm kê: tải file mẫu, chọn file bằng bàn phím, tạo phiếu nháp; file sai thì có bảng lỗi', async ({ page }) => {
  await adminLogin(page)
  const p = await createProduct(page, { name: `Kiểm kê e2e ${RUN}`, sku: `KK-E2E-${RUN}`, price: 500000, stockQty: 0, status: 'draft' })
  await page.goto('/admin/excel')
  const card = page.getByRole('region', { name: 'Kiểm kê', exact: true })

  const [download] = await Promise.all([page.waitForEvent('download'), card.getByRole('link', { name: 'Tải file mẫu' }).click()])
  expect(download.suggestedFilename()).toBe('kiem-ke-mau.xlsx')

  // Ô chọn file vẫn nằm trong trang, có nhãn, nhận tiêu điểm bàn phím.
  const input = card.getByLabel('Chọn file Excel: Kiểm kê')
  await expect(input).toHaveAttribute('type', 'file')
  await card.getByRole('link', { name: 'Tải file mẫu' }).focus()
  await page.keyboard.press('Tab')
  await expect(input).toBeFocused()

  const header = ['SKU', 'Tên', 'Tồn hệ thống', 'Số đếm']
  await input.setInputFiles({ name: 'kiem-ke.xlsx', mimeType: XLSX, buffer: await workbook(header, [[p.sku, p.sku, 0, 5]]) })
  const result = page.getByRole('region', { name: /Kết quả · Kiểm kê/ })
  const open = result.getByRole('link', { name: 'Mở phiếu nháp' })
  await expect(open).toHaveAttribute('href', /^\/admin\/kho\/phieu\/\d+$/)
  const id = Number((await open.getAttribute('href'))!.split('/').pop())
  try {
    const voucher = await (await page.request.get(`/api/inventory-vouchers/${id}?depth=0`)).json()
    expect(voucher).toMatchObject({ type: 'stocktake', status: 'draft' })
    expect(voucher.lines).toHaveLength(1)
  } finally {
    await page.request.delete(`/api/inventory-vouchers/${id}`)
  }

  await input.setInputFiles({ name: 'sai.xlsx', mimeType: XLSX, buffer: await workbook(header, [[`KHONG-CO-${RUN}`, 'x', 0, 2]]) })
  await expect(result.getByText('Chưa tạo phiếu.')).toBeVisible()
  await expect(result.getByRole('columnheader', { name: 'Dòng' })).toBeVisible()
  await expect(result.getByRole('cell', { name: `Không tìm thấy SKU KHONG-CO-${RUN}` })).toBeVisible()
  await expect(result.getByRole('link', { name: 'Mở phiếu nháp' })).toHaveCount(0)
})

test('điện thoại 390px: ba thẻ xếp dọc, trang không cuộn ngang', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await adminLogin(page)
  await page.goto('/admin/excel')
  for (const name of ['Sản phẩm', 'Tồn đầu kỳ', 'Kiểm kê']) await expect(page.getByRole('region', { name, exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
