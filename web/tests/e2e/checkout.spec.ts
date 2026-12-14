import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

const ADMIN = { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }
const CODE_RE = /QK\d{6}-[A-Z2-9]{4}/

type Item = { id: string; slug: string; name: string }

async function findProduct(request: APIRequestContext, namePart: string): Promise<Item> {
  const res = await request.get('/search-index.json')
  const items = (await res.json()) as Item[]
  const hit = items.find((i) => i.name.includes(namePart))
  if (!hit) throw new Error(`Không thấy sản phẩm seed: ${namePart}`)
  return hit
}

async function addFromProductPage(page: Page, slug: string) {
  await page.goto(`/san-pham/${slug}`)
  await page.waitForLoadState('networkidle') // let React hydrate before clicking
  const before = await page.evaluate(() => localStorage.getItem('qk-cart-v1'))
  await page.getByRole('button', { name: 'Thêm vào giỏ' }).first().click()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qk-cart-v1'))).not.toBe(before)
}

async function seedCart(page: Page, lines: { productId: string; qty: number }[]) {
  await page.addInitScript((l) => {
    if (!sessionStorage.getItem('qk-test-seeded')) {
      localStorage.setItem('qk-cart-v1', JSON.stringify(l))
      sessionStorage.setItem('qk-test-seeded', '1')
    }
  }, lines)
}

async function fillCustomer(page: Page, phone: string) {
  await page.getByLabel('Họ và tên').fill('Nguyễn Văn A')
  await page.getByLabel('Số điện thoại').fill(phone)
}

test('full checkout cod', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Logitech G304')
  const b = await findProduct(request, 'Logitech G102')
  await addFromProductPage(page, a.slug)
  await addFromProductPage(page, b.slug)

  await page.getByRole('button', { name: /Giỏ hàng/ }).first().click()
  const drawer = page.getByRole('dialog', { name: 'Giỏ hàng' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByText('1.080.000₫')).toBeVisible()
  await drawer.getByRole('link', { name: 'Đặt hàng' }).click()
  await expect(page).toHaveURL(/\/dat-hang$/)

  await fillCustomer(page, '0905 123 456')
  await page.getByRole('button', { name: 'Đặt hàng', exact: true }).click()

  await expect(page).toHaveURL(/\/dat-hang\/QK/, { timeout: 30_000 })
  const codeText = (await page.getByTestId('order-code').textContent()) ?? ''
  expect(codeText).toMatch(CODE_RE)
  const code = codeText.trim()

  const res = await page.request.get(`/api/orders/lookup?phone=0905123456&code=${code}`)
  expect(res.status()).toBe(200)
  const order = await res.json()
  expect(order.total).toBe(1080000)
  expect(order.payment).toBe('cod')

  await expect.poll(() => page.evaluate(() => localStorage.getItem('qk-cart-v1'))).toBe('[]')
  await expect(page.getByText('Cửa hàng sẽ gọi lại xác nhận trong giờ làm việc')).toBeVisible()
  await expect(page.locator('img[src^="https://img.vietqr.io/"]')).toHaveCount(0)

  const zalo = page.getByRole('button', { name: 'Gửi đơn cho cửa hàng qua Zalo' })
  await context.route(/zalo\.me/, (r) => r.fulfill({ body: 'ok', contentType: 'text/html' }))
  await zalo.click()
  await expect(page.getByRole('button', { name: 'Đã sao chép ✓' })).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain(`#${code}`)
  expect(text).toContain('Nguyễn Văn A')
})

test('bank transfer shows vietqr', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Logitech G304')
  await seedCart(page, [{ productId: a.id, qty: 1 }])
  await page.goto('/dat-hang')
  await page.waitForLoadState('networkidle')
  await fillCustomer(page, '0905 123 457')
  await page.getByRole('radio', { name: /Chuyển khoản/ }).check()
  await page.getByRole('button', { name: 'Đặt hàng', exact: true }).click()
  await expect(page).toHaveURL(/\/dat-hang\/QK/, { timeout: 30_000 })
  const qr = page.locator('img[src^="https://img.vietqr.io/"]')
  await expect(qr).toBeVisible()
  const code = ((await page.getByTestId('order-code').textContent()) ?? '').trim()
  await expect(qr).toHaveAttribute('alt', `Mã QR chuyển khoản 690.000₫ cho đơn ${code}`)
})

test('double click submits once', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Logitech G304')
  await seedCart(page, [{ productId: a.id, qty: 1 }])
  let posts = 0
  await page.route('**/api/orders/checkout', async (route) => {
    posts += 1
    await new Promise((r) => setTimeout(r, 400))
    await route.continue()
  })
  await page.goto('/dat-hang')
  await page.waitForLoadState('networkidle')
  await fillCustomer(page, '0905 123 458')
  const submit = page.getByRole('button', { name: 'Đặt hàng', exact: true })
  await submit.dblclick()
  await expect(page).toHaveURL(/\/dat-hang\/QK/, { timeout: 30_000 })
  expect(posts).toBe(1)
})

test('stale cart shows updated price', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Logitech G102')
  await seedCart(page, [{ productId: a.id, qty: 1 }])
  await page.goto('/gio-hang') // the cart page records the price the customer last saw
  await expect(page.getByText('390.000₫').first()).toBeVisible()

  const login = await request.post('/api/users/login', { data: ADMIN })
  expect(login.ok()).toBe(true)
  const token = (await login.json()).token as string
  const patch = (price: number) =>
    request.patch(`/api/products/${a.id}`, { data: { price }, headers: { Authorization: `JWT ${token}` } })
  try {
    expect((await patch(420000)).ok()).toBe(true)
    await page.goto('/dat-hang')
    const notice = page.getByRole('status').filter({ hasText: 'Giá đã thay đổi' })
    await expect(notice).toBeVisible()
    await expect(notice).toContainText('390.000₫ → 420.000₫')
    await expect(page.getByText('420.000₫').first()).toBeVisible()
  } finally {
    await patch(390000)
  }
})

test('invalid phone shows inline error', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Logitech G304')
  await seedCart(page, [{ productId: a.id, qty: 1 }])
  await page.goto('/dat-hang')
  await page.waitForLoadState('networkidle')
  const phone = page.getByLabel('Số điện thoại')
  await expect(phone).toHaveAttribute('type', 'tel')
  await expect(phone).toHaveAttribute('autocomplete', 'tel')
  await phone.fill('12345')
  await expect(page.getByText('Số điện thoại chưa đúng')).toHaveCount(0) // not while typing
  await phone.blur()
  const describedBy = ((await phone.getAttribute('aria-describedby')) ?? '').split(' ')
  expect(describedBy[0]).toBeTruthy()
  await expect(page.locator(`#${describedBy[0]}`)).toHaveText('Số điện thoại chưa đúng (ví dụ 0905 123 456)')
  await expect(phone).toHaveAttribute('aria-invalid', 'true')
})

test('order lookup', async ({ page }) => {
  await page.goto('/tra-don')
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Số điện thoại').fill('0905 123 456')
  await page.getByLabel('Mã đơn').fill('QK000000-ZZZZ')
  await page.getByRole('button', { name: 'Tra cứu' }).click()
  await expect(page.getByText('Không tìm thấy đơn. Kiểm tra lại số điện thoại và mã đơn.')).toBeVisible()
})

test('drawer: Esc closes and returns focus to the cart button', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const trigger = page.getByRole('button', { name: /Giỏ hàng/ }).first()
  await trigger.click()
  const drawer = page.getByRole('dialog', { name: 'Giỏ hàng' })
  await expect(drawer).toBeVisible()
  await expect(drawer.getByText('Giỏ hàng trống')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('success page without session asks for the phone', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Logitech G304')
  const res = await request.post('/api/orders/checkout', {
    data: {
      idempotencyKey: crypto.randomUUID(),
      customerName: 'Khách thử',
      phone: '0905 123 459',
      payment: 'cod',
      lines: [{ productId: a.id, qty: 1 }],
    },
  })
  expect(res.status()).toBe(201)
  const { code } = await res.json()
  await page.goto(`/dat-hang/${code}`)
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Số điện thoại').fill('0905123459')
  await page.getByRole('button', { name: 'Xem đơn' }).click()
  await expect(page.getByTestId('order-code')).toHaveText(code)
  await expect(page.getByRole('button', { name: 'Gửi đơn cho cửa hàng qua Zalo' })).toBeVisible()
})

async function adminPatchPrice(request: APIRequestContext, id: string, price: number) {
  const login = await request.post('/api/users/login', { data: ADMIN })
  const token = (await login.json()).token as string
  const r = await request.patch(`/api/products/${id}`, { data: { price }, headers: { Authorization: `JWT ${token}` } })
  expect(r.ok()).toBe(true)
}

test('price changes between load and submit: no order until the customer confirms the new price', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Rapoo M650')
  await seedCart(page, [{ productId: a.id, qty: 1 }])
  let posts = 0
  await page.route('**/api/orders/checkout', async (route) => {
    posts += 1
    await route.continue()
  })
  try {
    await page.goto('/dat-hang')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('350.000₫').first()).toBeVisible()
    await adminPatchPrice(request, a.id, 370000)
    await fillCustomer(page, '0905 123 460')
    const submit = page.getByRole('button', { name: 'Đặt hàng', exact: true })
    await submit.click()
    const alert = page.getByRole('alert').filter({ hasText: 'Giá đã cập nhật' })
    await expect(alert).toBeVisible({ timeout: 30_000 })
    await expect(alert).toContainText('350.000₫ → 370.000₫')
    expect(posts).toBe(0)
    await expect(page.getByText('370.000₫').first()).toBeVisible()
    await expect(submit).toBeEnabled()

    await submit.click()
    await expect(page).toHaveURL(/\/dat-hang\/QK/, { timeout: 30_000 })
    expect(posts).toBe(1)
    // The 201 total (what the server stored) is what the success page shows; no extra lookup call (IP rate limit).
    await expect(page.getByText('Tổng cộng').locator('..')).toContainText('370.000₫')
  } finally {
    await adminPatchPrice(request, a.id, 350000)
  }
})

test('lookup busy (429) on the success page keeps code, total, QR and Zalo', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const a = await findProduct(request, 'Logitech G304')
  await seedCart(page, [{ productId: a.id, qty: 1 }])
  await page.route('**/api/orders/lookup*', (r) => r.fulfill({ status: 429, json: { error: 'rate_limited' } }))
  await page.goto('/dat-hang')
  await page.waitForLoadState('networkidle')
  await fillCustomer(page, '0905 123 461')
  await page.getByRole('radio', { name: /Chuyển khoản/ }).check()
  await page.getByRole('button', { name: 'Đặt hàng', exact: true }).click()
  await expect(page).toHaveURL(/\/dat-hang\/QK/, { timeout: 30_000 })
  await expect(page.getByTestId('order-code')).toHaveText(CODE_RE)
  await expect(page.getByText('690.000₫').first()).toBeVisible()
  await expect(page.locator('img[src^="https://img.vietqr.io/"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gửi đơn cho cửa hàng qua Zalo' })).toBeVisible()
  await expect(page.getByText('Hệ thống đang bận, chưa tải được trạng thái đơn.')).toBeVisible()
  await expect(page.getByText('Bạn đã đặt nhiều đơn liên tiếp')).toHaveCount(0)
})

test('/tra-don 429 shows the lookup copy, not the checkout copy', async ({ page }) => {
  await page.route('**/api/orders/lookup*', (r) => r.fulfill({ status: 429, json: { error: 'rate_limited' } }))
  await page.goto('/tra-don')
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Số điện thoại').fill('0905 123 456')
  await page.getByLabel('Mã đơn').fill('QK000000-ZZZZ')
  await page.getByRole('button', { name: 'Tra cứu' }).click()
  await expect(page.getByText('Hệ thống đang bận, chưa tải được trạng thái đơn.')).toBeVisible()
  await expect(page.getByText('Bạn đã đặt nhiều đơn liên tiếp')).toHaveCount(0)
})
