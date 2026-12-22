// Run by Playwright globalSetup: pnpm exec payload run scripts/e2e-prepare.ts
// DATABASE_URL MUST already point at the TEST database (guarded below). Wipes orders, inquiries, stock-movements,
// request-logs, products, pages, posts, conversations, inbox-messages and its own e2e-gallery media, then re-seeds; it
// never runs against anything but the docker test DB.
import { getPayload } from 'payload'
import sharp from 'sharp'

import { findDeals } from '../src/lib/data/productsRead'
import config from '../src/payload.config'
import { runSeed } from '../src/lib/sample/seed'
import { ADMIN_SLOTS } from '../tests/e2e/admin'
import { GALLERY, PC_PHOTO_TIERS } from '../tests/e2e/gallery'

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
// purgeSample lets the ledger rows go (ledgerGuards refuses every other delete).
const ctx = { skipRevalidate: true, skipOrderGuard: true, skipProductGuard: true, purgeSample: true }
for (const collection of ['orders', 'inquiries', 'stock-movements', 'request-logs'] as const) {
  await payload.delete({ collection, where: { id: { exists: true } }, overrideAccess: true, context: ctx })
}
// Posted vouchers are never deletable through Payload (voucherGuards) and their lines hold FKs to products: clear them
// with SQL (test DB only, guarded above) so the product purge below cannot fail on a previous run's vouchers.
await payload.db.pool.query('delete from inventory_vouchers')
await payload.delete({ collection: 'suppliers', where: { id: { exists: true } }, overrideAccess: true, context: ctx })
// Purge ALL products (test DB only): an aborted run must not leave sample products with mutated prices behind.
await payload.delete({ collection: 'products', where: { id: { exists: true } }, overrideAccess: true, context: ctx })
// Test DB only (guarded above): pages/posts start from the seed's known set (policy pages, advice posts).
await payload.delete({ collection: 'pages', where: { id: { exists: true } }, overrideAccess: true, context: ctx })
await payload.delete({ collection: 'posts', where: { id: { exists: true } }, overrideAccess: true, context: ctx })
await runSeed(payload, { log: () => {}, skipImages: true })

// Generated photos (plain colour squares, no network) for the GALLERY products: one card with a single photo, one with
// three. Media from the previous run goes first; deleting the docs also removes their files.
// Worktrees may share one media folder with different test DBs: the DB name in the file name keeps each DB's photos
// apart (Payload would otherwise number a name another DB's file holds, e.g. -4, and the specs look for -1).
await payload.delete({ collection: 'media', where: { filename: { like: 'e2e-gallery-' } }, overrideAccess: true, context: ctx })
const photoIds: number[] = []
for (const [i, background] of ['#dfe6ef', '#f6d2a8', '#c4e3d3'].entries()) {
  const data = await sharp({ create: { width: 400, height: 400, channels: 3, background } }).webp().toBuffer()
  const name = `e2e-gallery-${i + 1}-${dbName}.webp`
  const m = await payload.create({ collection: 'media', data: { alt: name }, file: { data, mimetype: 'image/webp', name, size: data.length }, overrideAccess: true, context: ctx })
  photoIds.push(m.id as number)
}
for (const g of Object.values(GALLERY)) {
  const doc = (await payload.find({ collection: 'products', where: { sku: { equals: g.sku } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
  if (!doc || doc.name !== g.name) throw new Error(`e2e-prepare: không thấy sản phẩm mẫu ${g.sku} (${g.name}) để gắn ảnh`)
  const images = photoIds.slice(0, g.photos).map((image) => ({ image }))
  await payload.update({ collection: 'products', id: doc.id, data: { images }, overrideAccess: true, context: ctx })
}
// One case photo each for the PCs of these price tiers (same clean-up as above: the name starts with e2e-gallery-).
for (const [i, tier] of PC_PHOTO_TIERS.entries()) {
  const data = await sharp({ create: { width: 400, height: 400, channels: 3, background: ['#d6e0ee', '#efd9c4'][i] } }).webp().toBuffer()
  const name = `e2e-gallery-pc-${tier}-${dbName}.webp`
  const m = await payload.create({ collection: 'media', data: { alt: name }, file: { data, mimetype: 'image/webp', name, size: data.length }, overrideAccess: true, context: ctx })
  const pcs = await payload.find({ collection: 'products', where: { isPrebuiltPc: { equals: true }, priceTier: { equals: tier } }, limit: 0, pagination: false, depth: 0, overrideAccess: true })
  if (pcs.docs.length === 0) throw new Error(`e2e-prepare: seed không có PC dựng sẵn mức ${tier} triệu để gắn ảnh`)
  for (const pc of pcs.docs) await payload.update({ collection: 'products', id: pc.id, data: { images: [{ image: m.id as number }] }, overrideAccess: true, context: ctx })
}

// The seed already has dozens of in-stock products with compareAtPrice > price (home deals need 5). Deal #1, picked
// exactly as the home page does (findDeals: photo first, then saving), gets a sale end date a week ahead, so
// "Giá giảm đến hết dd/mm" shows on the home deal card and on its product page.
const [topDeal] = await findDeals()
if (!topDeal) throw new Error('e2e-prepare: seed không có sản phẩm đang giảm giá')
await payload.update({ collection: 'products', id: topDeal.id, data: { saleEndsAt: new Date(Date.now() + 7 * 86_400_000).toISOString() }, overrideAccess: true, context: ctx })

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
    // Khung chat trên web mặc định tắt; e2e chạy với khung chat bật (tests/e2e/chat.spec.ts tắt thử rồi bật lại).
    webChatEnabled: true,
  },
  overrideAccess: true,
  context: { skipRevalidate: true },
})

// Hộp thư (tests/e2e/inbox.spec.ts). Int specs share this DB and leave conversations behind, and the Zernio mock numbers
// its message ids from 1 on every run while inbox-messages.externalId is unique: start from no conversation at all (test
// DB only, guarded above). Then one Messenger conversation waiting for a person, its last customer message right now so
// the 24-hour reply window is open while the specs run.
await payload.delete({ collection: 'inbox-messages', where: { id: { exists: true } }, overrideAccess: true })
await payload.delete({ collection: 'conversations', where: { id: { exists: true } }, overrideAccess: true })
const inboxAt = new Date().toISOString()
const inboxConv = await payload.create({
  collection: 'conversations',
  overrideAccess: true,
  data: {
    key: 'messenger:e2e-conv',
    channel: 'messenger',
    externalId: 'e2e-conv',
    customerId: 'e2e-customer',
    customerName: 'Khách E2E',
    status: 'waiting',
    handoffReason: 'khong_co_cau_tra_loi',
    lastInboundAt: inboxAt,
    lastMessageAt: inboxAt,
  },
})
await payload.create({
  collection: 'inbox-messages',
  overrideAccess: true,
  data: { conversation: inboxConv.id, sender: 'customer', text: 'Card RTX 4060 còn hàng không ạ?', externalId: 'e2e-msg-1', sentAt: inboxAt },
})
// Comment thread under a Page post (tests/e2e/inbox.spec.ts): the customer's comment is right now, so the 7-day private
// reply window is open and no private reply has been sent for that comment.
const commentConv = await payload.create({
  collection: 'conversations',
  overrideAccess: true,
  data: {
    key: 'comment:e2e-comment-conv',
    channel: 'comment',
    externalId: 'e2e-comment-conv',
    customerId: 'e2e-commenter',
    customerName: 'Khách Bình Luận',
    status: 'waiting',
    post: { platformPostId: 'e2e-post-1', content: 'Bán card RTX 4060 mới 100%', permalink: 'https://www.facebook.com/e2e-page/posts/1' },
    lastInboundAt: inboxAt,
    lastMessageAt: inboxAt,
  },
})
await payload.create({
  collection: 'inbox-messages',
  overrideAccess: true,
  data: { conversation: commentConv.id, sender: 'customer', text: 'Card này còn không shop?', externalId: 'e2e-comment-1', authorId: 'e2e-commenter', sentAt: inboxAt },
})

// Admin accounts for the e2e specs, one per Playwright worker (tests/e2e/admin.ts explains why: concurrent logins of one
// account overwrite each other's session). The old shared account is removed too.
await payload.delete({ collection: 'users', where: { email: { like: 'e2e-admin' } }, overrideAccess: true })
for (let i = 0; i < ADMIN_SLOTS; i++) {
  await payload.create({ collection: 'users', data: { email: `e2e-admin-${i}@test.local`, password: 'e2e-admin-pass-1' }, overrideAccess: true })
}

process.exit(0)
