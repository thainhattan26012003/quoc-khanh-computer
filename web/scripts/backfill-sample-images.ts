// Run: pnpm images:sample — attaches images to sample products that have none yet,
// from imageUrls in seed/products.sample.json (official manufacturer images, sample data only).
import { getPayload } from 'payload'

import config from '../src/payload.config'
import { backfillSampleImages } from '../src/lib/sample/seed'

const payload = await getPayload({ config })
const r = await backfillSampleImages(payload)
console.log(`Xong: gắn ảnh ${r.updated} sản phẩm, bỏ qua ${r.skipped}, lỗi ${r.failed}.`)
process.exit(0)
