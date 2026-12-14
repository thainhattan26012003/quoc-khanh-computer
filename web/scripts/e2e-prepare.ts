// Run by Playwright globalSetup: pnpm exec payload run scripts/e2e-prepare.ts
// DATABASE_URL MUST already point at the TEST database (guarded below). Wipes orders, inquiries, stock-movements,
// request-logs, products, pages and posts, then re-seeds; it never runs against anything but the docker test DB.
import { getPayload } from 'payload'

import config from '../src/payload.config'
import { runSeed } from '../src/lib/sample/seed'

const url = process.env.DATABASE_URL ?? ''
const testUrl = process.env.DATABASE_URL_TEST ?? ''
if (!testUrl || url !== testUrl) {
  throw new Error('e2e-prepare: DATABASE_URL phải trùng DATABASE_URL_TEST (không chạm DB dev)')
}
// This script wipes `pages`: refuse anything that does not look like the docker test DB.
const parsed = new URL(testUrl)
const dbName = parsed.pathname.replace(/^\//, '')
const isLocal = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname)
if (!dbName.includes('test') || (isLocal && parsed.port !== '54329')) {
  throw new Error(`e2e-prepare: DATABASE_URL_TEST không giống DB test (db=${dbName}, port=${parsed.port}); dừng để không xóa dữ liệu`)
}

const payload = await getPayload({ config })

// Start from a clean catalog: int specs share this DB and leave products/orders behind. The seed's products are
// recreated below; orders go first because they reference products.
const ctx = { skipRevalidate: true, skipOrderGuard: true, skipProductGuard: true }
for (const collection of ['orders', 'inquiries', 'stock-movements', 'request-logs'] as const) {
  await payload.delete({ collection, where: { id: { exists: true } }, overrideAccess: true, context: ctx })
}
// Purge ALL products (test DB only): an aborted run must not leave sample products with mutated prices behind.
await payload.delete({ collection: 'products', where: { id: { exists: true } }, overrideAccess: true, context: ctx })
// Test DB only (guarded above): pages/posts start from the seed's known set (policy pages, advice posts).
await payload.delete({ collection: 'pages', where: { id: { exists: true } }, overrideAccess: true, context: ctx })
await payload.delete({ collection: 'posts', where: { id: { exists: true } }, overrideAccess: true, context: ctx })
await runSeed(payload, { log: () => {}, skipImages: true })

await payload.updateGlobal({
  slug: 'site-settings',
  data: {
    legalName: 'Công ty Test',
    brandName: 'Quốc Khánh Computer',
    taxCode: '0000000000',
    address: 'Hải Châu, Đà Nẵng',
    hotline: '0905123456',
    openingHours: '8:00 - 21:00 hằng ngày',
    boCongThuongUrl: 'http://online.gov.vn/test',
    zaloPhone: '0905123456',
    zaloGreeting: 'Chào cửa hàng',
    ownerDisplayName: 'Khánh',
    bank: { bankId: '970436', accountNo: '0123456789', accountName: 'QUOC KHANH COMPUTER' },
  },
  overrideAccess: true,
  context: { skipRevalidate: true },
})

// Admin account the e2e specs use to change prices through the REST API.
await payload.delete({ collection: 'users', where: { email: { equals: 'e2e-admin@test.local' } }, overrideAccess: true })
await payload.create({ collection: 'users', data: { email: 'e2e-admin@test.local', password: 'e2e-admin-pass-1' }, overrideAccess: true })

process.exit(0)
