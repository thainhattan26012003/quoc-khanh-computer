// Run: pnpm images:import [thư-mục] [--replace]
// Gắn ảnh từ một thư mục vào sản phẩm theo SKU: đặt tên file `<SKU>.jpg`, ảnh thứ 2 trở đi `<SKU>_2.jpg`.
// Mặc định thư mục là seed/images-manual. Sản phẩm đã có ảnh sẽ được bỏ qua, trừ khi thêm --replace.
// Sau khi chạy, khởi động lại `pnpm dev` (hoặc sửa 1 sản phẩm trong admin trên bản deploy) để web hiện ảnh mới.
import path from 'node:path'

import { getPayload } from 'payload'

import config from '../src/payload.config'
import { importImagesFromFolder } from '../src/lib/images/folderImport'

const args = process.argv.slice(2)
const replace = args.includes('--replace')
const dirArg = args.find((a) => !a.startsWith('--'))
const dir = path.resolve(dirArg ?? 'seed/images-manual')

const payload = await getPayload({ config })
const r = await importImagesFromFolder(payload, dir, { replace })
console.log(`\nThư mục: ${dir}`)
console.log(`Đã gắn ảnh: ${r.updated.length} sản phẩm`)
if (r.skippedHasImages.length) console.log(`Bỏ qua vì đã có ảnh (thêm --replace để thay): ${r.skippedHasImages.join(', ')}`)
if (r.unknownSku.length) console.log(`Không có sản phẩm với SKU: ${r.unknownSku.join(', ')}`)
for (const f of r.failed) console.log(`Lỗi ${f.file}: ${f.reason}`)
process.exit(0)
