import { expect, test, type Page } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }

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

async function g304Stock(page: Page): Promise<{ id: number; stockQty: number }> {
  const doc = (await getJson(page, '/api/products?where[slug][equals]=chuot-logitech-g304-lightspeed&depth=0')).docs[0]
  return { id: doc.id, stockQty: doc.stockQty }
}

test('anonymous visitors are redirected from quick order', async ({ page }) => {
  await page.goto('/nhanh/tao-don')
  await expect(page).toHaveURL(/\/admin\/login/, { timeout: 30_000 })
})

test('quick order on a phone creates a confirmed store order and deducts stock', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await adminLogin(page)
  const before = await g304Stock(page)

  await page.goto('/nhanh/tao-don')
  await page.waitForLoadState('networkidle')
  await page.getByRole('searchbox', { name: /Tìm sản phẩm/ }).fill('G304')
  await page.getByRole('button', { name: /G304/ }).first().click()
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await page.getByRole('button', { name: 'Tăng số lượng' }).click()
  await expect(page.getByLabel('Số lượng', { exact: true })).toHaveValue('3')
  await page.getByRole('button', { name: 'Lưu và chốt' }).click()

  const code = page.getByTestId('order-code')
  await expect(code).toHaveText(/QK\d{6}-[A-Z2-9]{4}/)
  const text = (await code.textContent())!.trim()

  const order = (await getJson(page, `/api/orders?where[code][equals]=${text}&depth=0`)).docs[0]
  expect(order.status).toBe('confirmed')
  expect(order.source).not.toBe('web')
  expect(order.customerName).toBe('Khách lẻ')
  expect(order.phone ?? null).toBeNull()
  expect(order.lines[0].qty).toBe(3)

  const after = await g304Stock(page)
  expect(after.stockQty).toBe(before.stockQty - 3)

  await page.getByRole('button', { name: 'Tạo đơn khác' }).click()
  await expect(page.getByRole('button', { name: 'Lưu và chốt' })).toBeVisible()
})

test('one-tap status action moves the order forward and cancel restores stock', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await adminLogin(page)
  const before = await g304Stock(page)
  const create = await page.request.post('/api/orders', {
    data: {
      source: 'zalo',
      status: 'confirmed',
      customerName: 'Khách e2e',
      phone: '0905123456',
      payment: 'cod',
      lines: [{ product: before.id, nameSnapshot: 'G304', unitPrice: 990000, qty: 1 }],
    },
  })
  const order = (await create.json()).doc
  await page.goto(`/admin/collections/orders/${order.id}`)
  await page.getByRole('button', { name: 'Chuyển sang Đang giao' }).click()
  await expect(page.getByRole('button', { name: 'Chuyển sang Hoàn thành' })).toBeVisible()

  await page.getByRole('button', { name: 'Hủy đơn' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận hủy' }).click()
  await expect(page.getByRole('button', { name: /Chuyển sang/ })).toHaveCount(0)
  expect((await g304Stock(page)).stockQty).toBe(before.stockQty)
})

// T3 gỡ beforeDashboard: /admin hiện thân tạm "Đang xây dựng" cho tới khi task Tổng quan (T4) viết màn hình mới
// và thay test này bằng test của màn hình đó.
test.fixme('admin dashboard shows the four blocks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await adminLogin(page)
  const blocks = page.getByRole('region', { name: 'Tổng quan cửa hàng' })
  await expect(blocks.getByRole('heading', { name: 'Đơn mới' })).toBeVisible()
  await expect(blocks.getByRole('heading', { name: 'Doanh thu' })).toBeVisible()
  await expect(blocks.getByRole('heading', { name: 'Sắp hết hàng' })).toBeVisible()
  await expect(blocks.getByRole('heading', { name: 'Bán chạy tháng này' })).toBeVisible()
})
