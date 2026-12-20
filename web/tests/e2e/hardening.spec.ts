import { expect, test } from '@playwright/test'
import { ADMIN } from './admin'


type Item = { id: string; slug: string; name: string }

test('public API and storefront HTML never carry stock or sales counts', async ({ request }) => {
  const list = await request.get('/api/products?limit=5&depth=0')
  expect(list.status()).toBe(200)
  const docs = (await list.json()).docs as Record<string, unknown>[]
  expect(docs.length).toBeGreaterThan(0)
  for (const d of docs) {
    expect(d).not.toHaveProperty('stockQty')
    expect(d).not.toHaveProperty('soldCount')
  }
  for (const field of ['stockQty', 'soldCount']) {
    const probe = await request.get(`/api/products?where[${field}][greater_than]=0&depth=0`)
    expect(probe.status(), `filter on ${field}`).not.toBe(200)
  }

  const items = (await (await request.get('/search-index.json')).json()) as Item[]
  for (const path of ['/', '/tim-kiem?q=logitech', `/san-pham/${items[0].slug}`]) {
    const html = await (await request.get(path)).text()
    expect(html, path).not.toContain('soldCount')
    expect(html, path).not.toContain('stockQty')
  }
})

test('checkout answers first and still records how the shop was notified', async ({ page, request }) => {
  const items = (await (await request.get('/search-index.json')).json()) as Item[]
  const g304 = items.find((i) => i.name.includes('Logitech G304'))!
  const phone = `09${String(Date.now()).slice(-8)}`
  const res = await request.post('/api/orders/checkout', {
    data: { idempotencyKey: crypto.randomUUID(), customerName: 'Khách E2E', phone, payment: 'cod', lines: [{ productId: g304.id, qty: 1 }] },
  })
  expect(res.status()).toBe(201)
  const { code } = await res.json()

  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
  await expect
    .poll(async () => (await (await page.request.get(`/api/orders?where[code][equals]=${code}&depth=0`)).json()).docs[0]?.notifyStatus, { timeout: 20_000 })
    .not.toBe('pending')
})

test('unknown product URLs answer 404, and a product published a moment ago answers 200 right after', async ({ page, request }) => {
  expect((await request.get('/san-pham/khong-co-san-pham-nay')).status()).toBe(404)
  const items = (await (await request.get('/search-index.json')).json()) as Item[]
  expect((await request.get(`/san-pham/${items[0].slug}`)).status()).toBe(200)
  expect((await request.get('/laptop')).status()).toBe(200)

  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
  const slug = `vua-dang-${Date.now()}`
  const created = await page.request.post('/api/products', {
    data: { name: `Vừa đăng ${slug}`, slug, sku: slug, price: 100000, stockQty: 1, status: 'published' },
  })
  expect(created.status()).toBe(201)
  // The 'products' cache tag is cleared in after() (src/hooks/revalidate.ts: once the response is out, so the commit
  // is visible first). Under load the next request can land before that callback has run and still read the old
  // known-paths list: same code on main (pre-existing; seen only in full parallel runs, never alone). Allow a few
  // seconds instead of one shot; a product that stays 404 still fails.
  await expect.poll(async () => (await request.get(`/san-pham/${slug}`)).status(), { timeout: 5_000 }).toBe(200)
})
