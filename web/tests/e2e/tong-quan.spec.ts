import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// Tổng quan (T4, kế hoạch mục 4.7a).
const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const RUN = Date.now().toString(36)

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

// Màn hình Tổng quan, không tính menu trái (T3 kiểm menu ở admin-shell.spec.ts).
async function seriousViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .exclude('nextjs-portal')
    .exclude('nav[aria-label="Quản trị"]')
    .analyze()
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
}

test('chưa đăng nhập: /admin về trang đăng nhập, không lộ số', async ({ page }) => {
  await page.goto('/admin?range=7d')
  await expect(page).toHaveURL(/\/admin\/login/)
  await expect(page.getByText('Việc hôm nay')).toHaveCount(0)
  await expect(page.getByText('Giá trị tồn kho')).toHaveCount(0)
  await expect(page.getByText(/\d₫|\d ₫/)).toHaveCount(0)
})

test('tổng quan: việc hôm nay, chọn kỳ, biểu đồ, điện thoại, axe', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)

  // Sản phẩm nháp (trang khách không thấy): một phiếu DK đã ghi sổ để màn hình có biểu đồ thay cho "Bắt đầu dùng kho",
  // và một phiếu nháp để "Việc hôm nay" có câu phiếu kho nháp.
  const product = await createDoc(page, 'products', {
    name: `Hàng tổng quan e2e ${RUN}`,
    sku: `TQ-E2E-${RUN}`,
    price: 900000,
    status: 'draft',
  })
  const opening = await createDoc(page, 'inventory-vouchers', {
    type: 'opening',
    lines: [{ product: product.id, qty: 2, unitCost: 500000 }],
  })
  const posted = await page.request.post(`/api/inventory-vouchers/${opening.id}/post`)
  expect(posted.ok(), await posted.text()).toBe(true)
  const draft = await createDoc(page, 'inventory-vouchers', {
    type: 'stocktake',
    lines: [{ product: product.id, qty: 2 }],
  })

  try {
    await page.goto('/admin')
    await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan' })).toBeVisible()

    const todo = page.getByRole('region', { name: 'Việc hôm nay' })
    const drafts = todo.getByRole('link', { name: /phiếu kho nháp/ })
    await expect(drafts).toHaveAttribute('href', '/admin/kho/phieu?status=draft')

    // Kỳ mặc định là tháng này; bấm "7 ngày" thì URL đổi và nút đó được nhấn.
    const period = page.getByRole('group', { name: 'Kỳ xem' })
    await expect(period.getByRole('button', { name: 'Tháng này' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await period.getByRole('button', { name: '7 ngày' }).click()
    await expect(page).toHaveURL(/[?&]range=7d(&|$)/)
    await expect(period.getByRole('button', { name: '7 ngày' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(period.getByRole('button', { name: 'Tháng này' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    // Biểu đồ luôn kèm dạng bảng.
    const chart = page.getByRole('region', { name: 'Doanh thu và lãi gộp theo ngày', exact: true })
    await expect(chart.locator('details summary', { hasText: 'Xem dạng bảng' })).toBeVisible()

    for (const name of ['Doanh thu', 'Lãi gộp', 'Số đơn chốt', 'Giá trị tồn kho'])
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible()
    await expect(page.getByRole('region', { name: 'Cần nhập hàng', exact: true })).toBeVisible()

    expect(await seriousViolations(page)).toEqual([])

    // Kỳ lạ trên URL: rơi về tháng này, có cảnh báo, không lỗi.
    await page.goto('/admin?range=abc')
    await expect(page.getByRole('status').filter({ hasText: 'Kỳ xem không hợp lệ' })).toBeVisible()
    await expect(period.getByRole('button', { name: 'Tháng này' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    // Điện thoại 390px: trang không cuộn ngang.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin')
    await expect(page.getByRole('heading', { level: 1, name: 'Tổng quan' })).toBeVisible()
    const widths = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(widths.scroll).toBeLessThanOrEqual(widths.client)
    expect(await seriousViolations(page)).toEqual([])
  } finally {
    // Dọn phiếu nháp của lần chạy này (phiếu đã ghi sổ không xóa được, nằm trên sản phẩm nháp riêng).
    await page.request.delete(`/api/inventory-vouchers/${draft.id}`)
  }
})
