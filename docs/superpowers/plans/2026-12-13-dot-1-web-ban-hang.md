# Đợt 1: Web bán hàng Quốc Khánh Computer: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ra mắt web bán hàng gồm danh mục, chi tiết sản phẩm, tìm kiếm, giỏ hàng, đặt đơn (lưu đơn, báo cho chủ cửa hàng qua Zalo Bot, khách chuyển sang Zalo cá nhân), và trang quản trị gồm sản phẩm, đơn hàng, tồn kho đơn giản, tạo đơn nhanh, dashboard.

**Architecture:** Một ứng dụng Next.js chứa Payload CMS (tạo từ template `blank` của `create-payload-app`), dùng Postgres. Toàn bộ quy tắc nghiệp vụ nằm trong `src/lib/domain/`, viết dạng hàm thuần để test bằng unit test. Collection và hook của Payload gọi các hàm này. Trang bán hàng đọc dữ liệu qua Payload Local API và cache bằng `'use cache'` + `cacheTag`. Mỗi lần sản phẩm thay đổi thì `revalidateTag` để làm mới cache. Tồn kho đợt 1 là một trường số lượng trên sản phẩm, kèm sổ `stock-movements`. Đợt 2 sẽ dùng chính sổ này làm nền cho phiếu kho, nên không phải đổi cấu trúc dữ liệu.

**Tech Stack:**
- Next.js (giữ đúng phiên bản template Payload ghim, không tự nâng)
- Payload 3 + `@payloadcms/db-postgres` + `@payloadcms/storage-s3` (trỏ tới Supabase Storage) + `@payloadcms/email-resend`
- TypeScript, pnpm, Vitest, Playwright, `@axe-core/playwright`
- Fuse.js, exceljs, zod, sonner
- `next/font/google`: IBM Plex Sans + IBM Plex Mono (subset `vietnamese`)

**Spec:** [docs/spec.md](../../spec.md), [docs/design-plan.md](../../design-plan.md)

## Global Constraints

- Thư mục code: `p:\ba\web`. Tài liệu: `p:\ba\docs`. Một repo git ở `p:\ba`.
- Node 22, pnpm 9. Postgres để test chạy bằng Docker, cổng `54329`.
- Ngôn ngữ giao diện: tiếng Việt, `<html lang="vi">`. Tên định danh trong code: tiếng Anh.
- Định dạng tiền: `12.490.000₫` (dấu chấm ngăn nghìn, ký hiệu ₫ đứng liền sau). Giá dùng `tabular-nums`.
- Màu hướng A, lấy đúng token ở design-plan §3.4:
  - nền `#ffffff`, bề mặt `#f4f4f2`, chữ `#1f2b4d`, chữ phụ `#5b6478`, viền `#e3e4e8`
  - nhấn `#f7941d`, chữ trên nền nhấn `#1f2b4d`, cam đậm `#a85400`
  - khu Gaming: nền `#0e1526`, bề mặt `#18223a`, chữ `#f2f4f8`, chữ phụ `#a9b1c4`
  - trạng thái: còn hàng `#0f7d45`, đặt trước `#b45309`, hết hàng `#6b7280`, lỗi `#dc2626`
  - **Cam `#f7941d` không bao giờ dùng làm màu chữ trên nền sáng.**
- Bo góc: thẻ 12px, nút 10px, ô nhập 8px. Khoảng cách theo hệ 4/8. Nội dung rộng tối đa 1280px.
- Chuyển động:
  - Token: `--ease-out: cubic-bezier(0.23,1,0.32,1)`, `--ease-drawer: cubic-bezier(0.32,0.72,0,1)`.
  - Nút: `:active` thu nhỏ 0.97 trong 160ms.
  - Hover chỉ áp dụng trong `@media (hover:hover) and (pointer:fine)`.
  - Mở bằng phím tắt thì không có hiệu ứng.
  - Không carousel tự chạy, không hiệu ứng hiện dần khi cuộn. Tôn trọng `prefers-reduced-motion`.
  - Chỉ animate `transform` và `opacity`.
- A11y: chữ 4.5:1, vùng chạm ≥ 44px, focus ring luôn nhìn thấy, ô nhập có label thật, lỗi nằm dưới ô và gắn `aria-describedby`.
- Không tự động hóa Zalo cá nhân. Link Zalo luôn có dạng `https://zalo.me/<sđt>`. Nội dung tin được sao chép vào clipboard để khách tự dán.
- Không có thanh toán online. Chỉ có `cod` và `bank_transfer` (VietQR).
- Dữ liệu mẫu luôn có `isSample: true`. Lệnh `pnpm check:launch` báo lỗi nếu còn bất kỳ bản ghi mẫu nào.
- Mọi lời gọi Local API trong hook đều truyền `req`. Mọi route công khai đều gọi với `overrideAccess: false`, trừ chỗ ghi rõ lý do.
- Không bao giờ in giá trị của biến môi trường hay secret ra log.

## Review Focus

1. **Khách sửa giá hoặc số lượng gửi lên.** Server bỏ qua giá client gửi, tính lại từ DB. `qty` phải là số nguyên từ 1 đến 99. Sản phẩm không tồn tại hoặc chưa đăng bán thì từ chối, kèm lỗi theo từng dòng. (Task 6, test `rejects tampered price and unknown product`)
2. **Bấm gửi hai lần hoặc mạng chập chờn khiến client gửi lại.** Cùng `idempotencyKey` thì chỉ tạo **một** đơn và trả về đúng đơn đó. (Task 6, test `same idempotency key returns same order`)
3. **SĐT Việt Nam nhập nhiều kiểu.** `+84 905 123 456`, `84905123456`, `0905.123.456` đều chuẩn hóa thành `0905123456`. Chuỗi sai trả lỗi ngay dưới ô SĐT. (Task 2, test `normalizePhoneVN`)
4. **Giá đổi hoặc sản phẩm bị ẩn trong lúc nằm trong giỏ.** Trang đặt hàng hiện giá mới và báo rõ dòng nào bị loại. Không được tạo đơn với giá cũ. (Task 11, e2e `stale cart shows updated price`)
5. **Zalo Bot lỗi hoặc hết hạn mức.** Đơn vẫn được lưu và vẫn gửi email dự phòng. `notifyStatus` ghi lại kết quả. Dashboard đếm số đơn "chưa báo được". (Task 6, test `zalo failure falls back to email and records status`)

---

## Cấu trúc file

```
p:\ba\
  docs\ (spec.md, design-plan.md, zalo-bot-spike.md, plans\)
  web\
    docker-compose.test.yml          # Postgres test, cổng 54329
    .env.example                     # danh sách biến, không có giá trị
    src\payload.config.ts
    src\collections\                 # Users, Media, Categories, Brands, Products, Orders,
                                     # StockMovements, Inquiries, Posts, Pages, AuditLogs
    src\globals\SiteSettings.ts
    src\hooks\                       # auditLog.ts, revalidateProduct.ts, orderStock.ts
    src\lib\domain\                  # hàm thuần: money, phone, text, stock, orderCode,
                                     # orderStatus, zaloText, vietqr, totals, filters, search, types
    src\lib\notify\                  # zaloBot.ts, email.ts, notifyNewOrder.ts
    src\lib\data\                    # truy vấn có cache cho storefront: products.ts, categories.ts, settings.ts
    src\endpoints\                   # checkout.ts, orderLookup.ts, inquiry.ts, searchIndex.ts, excel.ts
    src\app\(frontend)\              # trang bán hàng
    src\app\(frontend)\nhanh\        # trang nhân viên cho mobile: tạo đơn nhanh, Excel
    src\app\(payload)\               # admin (template sinh ra)
    src\components\store\            # Header, MegaNav, BottomBar, Footer, ProductCard, CartDrawer,
                                     # SearchPopover, FilterPanel, ZaloButton, VietQr, Toaster
    src\components\admin\            # DashboardBlocks.tsx (beforeDashboard)
    src\styles\tokens.css
    scripts\                         # seed-sample.ts, purge-sample.ts, check-launch.ts, zalo-bot-spike.mjs
    seed\products.sample.json
    tests\unit\  tests\int\  tests\e2e\
```

---

### Task 1: Bước 0: dựng thử Zalo Bot và chốt kênh báo đơn

Task này độc lập với các task khác. Kết quả của nó quyết định Task 6 dùng Zalo Bot hay Telegram.

**Files:**
- Create: `web/scripts/zalo-bot-spike.mjs`
- Create: `docs/zalo-bot-spike.md`

**Interfaces:**
- Produces: kết luận `NOTIFY_PRIMARY = 'zalo_bot' | 'telegram'`, ghi trong `docs/zalo-bot-spike.md`. Kèm định dạng request và response thật của `sendMessage`, ví dụ `POST https://bot-api.zaloplatforms.com/bot{TOKEN}/sendMessage` với body `{ chat_id, text }`. Xác minh lại theo tài liệu tại bot.zaloplatforms.com.

- [ ] **Step 1:** Chủ cửa hàng tạo bot ở bot.zaloplatforms.com bằng tài khoản Zalo cá nhân, rồi nhắn cho bot một tin để lấy `chat_id` (qua `getUpdates`). Lưu `ZALO_BOT_TOKEN` và `ZALO_BOT_CHAT_ID` vào `web/.env.local`. Không commit file này.
- [ ] **Step 2:** Viết `zalo-bot-spike.mjs`. Script đọc 2 biến trên, gửi `"[Thử] Đơn #TEST lúc <giờ>"`, rồi in ra HTTP status và field `ok` của response. Không in token.
- [ ] **Step 3:** Chạy `node web/scripts/zalo-bot-spike.mjs`. Kết quả đạt: chủ cửa hàng nhận được tin trong Zalo.
- [ ] **Step 4:** Chạy lại script sau **3 ngày** và sau **8 ngày**, trong thời gian đó chủ cửa hàng không nhắn gì cho bot. Ghi lại kết quả. Thử thêm việc thêm bot vào một nhóm rồi gửi vào nhóm đó.
- [ ] **Step 5:** Ghi `docs/zalo-bot-spike.md` gồm: các mốc đã thử, mã lỗi nếu có (422/429), kết luận `NOTIFY_PRIMARY`. Nếu bot không gửi được sau 8 ngày thì chọn `telegram`.
- [ ] **Step 6: Commit** `docs: zalo bot spike result`

---

### Task 2: Khởi tạo dự án và design token

**Files:**
- Create: `web/` (chạy `npx create-payload-app@latest -t blank`, chọn Postgres, pnpm)
- Create: `web/docker-compose.test.yml`, `web/.env.example`, `web/src/styles/tokens.css`
- Modify: `web/src/app/(frontend)/layout.tsx` (font, `lang="vi"`, import token)
- Create: `.gitignore` ở gốc (`node_modules`, `.env*` trừ `.env.example`, `.next`, `test-results`)
- Test: `web/tests/int/health.int.spec.ts`

**Interfaces:**
- Produces:
  - Lệnh `pnpm test:unit` (Vitest, `tests/unit`), `pnpm test:int` (Vitest, `tests/int`, cần `DATABASE_URL_TEST`), `pnpm test:e2e` (Playwright).
  - Các biến CSS trong `tokens.css`: `--c-bg`, `--c-surface`, `--c-ink`, `--c-muted`, `--c-border`, `--c-accent`, `--c-on-accent`, `--c-accent-text`, `--c-dark-bg`, `--c-dark-surface`, `--c-dark-ink`, `--c-dark-muted`, `--c-stock`, `--c-preorder`, `--c-out`, `--c-error`, `--radius-card`, `--radius-btn`, `--radius-input`, `--ease-out`, `--ease-drawer`. Khối `[data-theme="dark"]` đổi các biến `--c-bg`, `--c-surface`, `--c-ink`, `--c-muted` sang giá trị của khu Gaming.

- [ ] **Step 1:** `git init` ở `p:\ba`. Tạo `.gitignore`. Chạy create-payload-app vào `web/` và **giữ nguyên** phiên bản Next/Payload mà template ghim.
- [ ] **Step 2:** `docker-compose.test.yml` dùng `postgres:16`, cổng `54329:5432`, DB `qk_test`. Viết test `health.int.spec.ts`: `getPayload({ config })` chạy thành công, và `payload.find({ collection: 'users' })` trả về object có `docs`.
- [ ] **Step 3:** Chạy `docker compose -f docker-compose.test.yml up -d` rồi `pnpm test:int`. Kết quả mong đợi: PASS. Nếu template chưa có cấu hình Vitest thì thêm `vitest.config.ts` với 2 project `unit` và `int`.
- [ ] **Step 4:** Viết `tokens.css` theo Global Constraints. Trong layout, dùng `next/font/google` cho `IBM_Plex_Sans` (weight 400, 500, 600) và `IBM_Plex_Mono` (weight 400, 500), cả hai có `subsets: ['latin','vietnamese']`, rồi gắn vào `--font-sans` và `--font-mono`.
- [ ] **Step 5:** Chạy `pnpm dev`. Mở `/admin`, tạo user đầu tiên. Mở `/`, thấy font Plex. Kết quả mong đợi: không có lỗi trên console.
- [ ] **Step 6: Commit** `chore: scaffold next + payload, tokens, test setup`

---

### Task 3: Domain thuần, phần 1: tiền, SĐT, chữ, tồn kho, mã đơn, trạng thái đơn

**Files:**
- Create: `web/src/lib/domain/{types,money,phone,text,stock,orderCode,orderStatus,totals}.ts`
- Test: `web/tests/unit/domain.spec.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type OrderStatus = 'new'|'confirmed'|'shipping'|'completed'|'cancelled'`
  - `type StockStatus = 'in_stock'|'preorder'|'out_of_stock'`
  - `type PaymentMethod = 'cod'|'bank_transfer'`
  - `type OrderSource = 'web'|'zalo'|'store'`
  - `type StockEffect = 'deduct'|'restore'|'none'`
- Produces (functions):
  - `formatVnd(n: number): string`
  - `normalizePhoneVN(input: string): string | null`
  - `stripVietnamese(s: string): string`: chữ thường, bỏ dấu, `đ` thành `d`, gộp khoảng trắng.
  - `slugifyVi(s: string): string`
  - `getStockStatus(p: { stockQty: number; allowPreorder: boolean }): StockStatus`
  - `generateOrderCode(now: Date, rand: () => number): string`: dạng `QK` + `yyMMdd` (giờ Asia/Ho_Chi_Minh) + `-` + 4 ký tự lấy từ `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
  - `canTransition(from: OrderStatus, to: OrderStatus): boolean`
  - `nextStatus(s: OrderStatus): OrderStatus | null`: new→confirmed→shipping→completed, còn lại trả `null`.
  - `stockEffect(from: OrderStatus, to: OrderStatus): StockEffect`
  - `computeTotals(lines: { unitPrice: number; qty: number }[]): { subtotal: number; total: number }`: đợt 1 có `total === subtotal`, phí ship báo sau.

- [ ] **Step 1: Viết test thất bại** với các giá trị chính xác sau:

```ts
expect(formatVnd(12490000)).toBe('12.490.000₫')
expect(formatVnd(0)).toBe('0₫')
for (const s of ['+84 905 123 456','84905123456','0905.123.456','0905 123 456'])
  expect(normalizePhoneVN(s)).toBe('0905123456')
for (const s of ['12345','0905','abc','+1 415 555 0100','00905123456'])
  expect(normalizePhoneVN(s)).toBeNull()
expect(stripVietnamese('Chuột  Logitech ĐEN')).toBe('chuot logitech den')
expect(slugifyVi('Laptop ASUS Vivobook 15 OLED (2024)')).toBe('laptop-asus-vivobook-15-oled-2024')
expect(getStockStatus({ stockQty: 2, allowPreorder: false })).toBe('in_stock')
expect(getStockStatus({ stockQty: 0, allowPreorder: true })).toBe('preorder')
expect(getStockStatus({ stockQty: -1, allowPreorder: false })).toBe('out_of_stock')
expect(generateOrderCode(new Date('2026-12-13T20:00:00Z'), () => 0)).toBe('QK261214-AAAA') // đã sang ngày 14 theo giờ VN
// bảng chuyển trạng thái
expect(canTransition('new','confirmed')).toBe(true)
expect(canTransition('new','cancelled')).toBe(true)
expect(canTransition('confirmed','cancelled')).toBe(true)
expect(canTransition('shipping','cancelled')).toBe(true)
expect(canTransition('completed','cancelled')).toBe(false)
expect(canTransition('cancelled','confirmed')).toBe(false)
expect(canTransition('new','shipping')).toBe(false)
expect(stockEffect('new','confirmed')).toBe('deduct')
expect(stockEffect('new','cancelled')).toBe('none')
expect(stockEffect('confirmed','cancelled')).toBe('restore')
expect(stockEffect('shipping','cancelled')).toBe('restore')
expect(stockEffect('confirmed','shipping')).toBe('none')
expect(computeTotals([{ unitPrice: 690000, qty: 1 }, { unitPrice: 150000, qty: 2 }])).toEqual({ subtotal: 990000, total: 990000 })
```

- [ ] **Step 2:** Chạy `pnpm test:unit`. Kết quả mong đợi: FAIL, báo module không tồn tại.
- [ ] **Step 3:** Cài đặt các hàm.
  - `normalizePhoneVN`: bỏ mọi ký tự không phải số, đổi tiền tố `84` thành `0`. Chỉ chấp nhận chuỗi 10 số bắt đầu bằng `03`, `05`, `07`, `08` hoặc `09`.
  - `stripVietnamese`: dùng `normalize('NFD')`, bỏ dấu kết hợp, rồi xử lý riêng `đ`/`Đ`.
- [ ] **Step 4:** Chạy `pnpm test:unit`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(domain): money, phone, text, stock, order code, status`

---

### Task 4: Domain thuần, phần 2: nội dung Zalo, VietQR, bộ lọc, tìm kiếm

**Files:**
- Create: `web/src/lib/domain/{zaloText,vietqr,filters,search}.ts`
- Test: `web/tests/unit/domain2.spec.ts`

**Interfaces:**
- Consumes: `formatVnd`, `stripVietnamese` (Task 3).
- Produces:
  - `type OrderSummary = { code: string; lines: { name: string; qty: number; unitPrice: number }[]; total: number; payment: PaymentMethod; customerName: string; phone: string }`
  - `buildZaloOrderText(o: OrderSummary, greeting: string, siteHost: string): string`
  - `buildZaloProductText(p: { name: string; price: number | null; url: string }): string`
  - `zaloChatUrl(phone: string): string`: trả về `https://zalo.me/` + `normalizePhoneVN(phone)`.
  - `buildVietQrUrl(b: { bankId: string; accountNo: string; accountName: string }, amount: number, addInfo: string): string`: theo định dạng quick link của VietQR `https://img.vietqr.io/image/{bankId}-{accountNo}-compact2.png?amount=&addInfo=&accountName=`, các tham số được encode URL. Xác minh lại tại vietqr.io khi cài.
  - `type FilterDefinition = { key: string; label: string; kind: 'enum' | 'range'; unit?: string }`
  - `type ListingProduct = { id: string; slug: string; name: string; brand: string; image: string | null; shortSpecs: string; price: number | null; compareAtPrice: number | null; badges: ('hot' | 'new')[]; stockStatus: StockStatus; attrs: Record<string, string | number>; soldCount: number; createdAt: string }`
  - `type ListingFilters = { brands: string[]; priceMin?: number; priceMax?: number; inStockOnly: boolean; attrs: Record<string, string[] | { min?: number; max?: number }>; sort: 'best' | 'price_asc' | 'price_desc' | 'new'; page: number }`
  - `parseFilters(sp: URLSearchParams, defs: FilterDefinition[]): ListingFilters`
  - `serializeFilters(f: ListingFilters): string`: thứ tự key ổn định. Khi đi qua `parseFilters` rồi `serializeFilters` phải ra đúng chuỗi ban đầu.
  - `applyFilters(ps: ListingProduct[], f: ListingFilters): { items: ListingProduct[]; total: number }`: 24 sản phẩm một trang. Sản phẩm `price === null` không bị loại bởi bộ lọc giá, và luôn xếp cuối khi sắp xếp theo giá.
  - `type SearchItem = { id: string; slug: string; name: string; brand: string; categoryName: string; price: number | null; image: string | null }`
  - `createSearch(items: SearchItem[]): (q: string, limit?: number) => SearchItem[]`: dùng Fuse.js trên các trường đã qua `stripVietnamese`, `threshold` 0.35, mặc định trả 6 kết quả.

- [ ] **Step 1: Viết test thất bại:**

```ts
expect(buildZaloOrderText({ code: 'QK261213-7KQ4', lines: [{ name: 'Chuột Logitech G304', qty: 1, unitPrice: 690000 }, { name: 'Lót chuột SteelSeries QcK', qty: 2, unitPrice: 150000 }], total: 990000, payment: 'cod', customerName: 'Nguyễn Văn A', phone: '0905123456' }, 'Chào cửa hàng', 'quockhanhcomputer.vn')).toBe(
`Chào cửa hàng, em vừa đặt đơn #QK261213-7KQ4 trên quockhanhcomputer.vn:
- 1 x Chuột Logitech G304: 690.000₫
- 2 x Lót chuột SteelSeries QcK: 300.000₫
Tổng: 990.000₫ (chưa gồm phí ship nếu có)
Thanh toán: Tiền mặt khi nhận hàng
Tên: Nguyễn Văn A · SĐT: 0905123456`)
expect(buildZaloProductText({ name: 'Màn hình LG 27GR75Q', price: null, url: 'https://x.vn/san-pham/lg' })).toBe('Em quan tâm: Màn hình LG 27GR75Q (liên hệ báo giá)\nhttps://x.vn/san-pham/lg')
expect(zaloChatUrl('+84 905 123 456')).toBe('https://zalo.me/0905123456')
expect(buildVietQrUrl({ bankId: 'vcb', accountNo: '0123456789', accountName: 'CONG TY QUOC KHANH' }, 990000, 'QK261213-7KQ4')).toBe('https://img.vietqr.io/image/vcb-0123456789-compact2.png?amount=990000&addInfo=QK261213-7KQ4&accountName=CONG%20TY%20QUOC%20KHANH')
// bộ lọc: tạo 5 sản phẩm mẫu (1 sản phẩm price null), kiểm tra lọc theo hãng, khoảng giá,
// attrs enum (ram: ['16GB']), attrs range (refresh: {min:144}), inStockOnly, 4 kiểu sort
// (null luôn cuối), phân trang, và đi một vòng parse/serialize trên 'brand=asus,lenovo&price=10000000-20000000&ram=16GB&sort=price_asc'
const search = createSearch(items)
expect(search('chuot logitec')[0].name).toBe('Chuột Logitech G304')
expect(search('vivobok')[0].slug).toBe('laptop-asus-vivobook-15-oled')
expect(search('')).toEqual([])
```

- [ ] **Step 2:** Chạy `pnpm test:unit`. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt. `payment` được dịch thành `cod` → "Tiền mặt khi nhận hàng", `bank_transfer` → "Chuyển khoản".
- [ ] **Step 4:** Chạy `pnpm test:unit`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(domain): zalo text, vietqr, filters, search`

---

### Task 5: Collections danh mục, sản phẩm, cài đặt và nhật ký sửa

**Files:**
- Create: `web/src/collections/{Users,Media,Categories,Brands,Products,AuditLogs,Posts,Pages}.ts`, `web/src/globals/SiteSettings.ts`
- Create: `web/src/hooks/{auditLog,revalidateProduct}.ts`
- Modify: `web/src/payload.config.ts` (đăng ký collection, `storage-s3` dùng biến `S3_ENDPOINT` và `forcePathStyle: true` cho Supabase, `email-resend`)
- Test: `web/tests/int/catalog.int.spec.ts`

**Interfaces:**
- Consumes: `slugifyVi`, `getStockStatus` (Task 3).
- Produces: các slug và field sau, Task 6 trở đi dùng đúng tên này.
  - `users`: auth, `name`. Mọi user đều có cùng quyền quản trị.
  - `categories`: `name`, `slug` (tự sinh), `parent` (rel categories), `order`, `theme` (`'light'|'dark'`), `filterDefinitions[]` (`key`, `label`, `kind`, `unit`), `image`.
  - `brands`: `name`, `slug`, `logo`.
  - `products`:
    - Thông tin: `name`, `slug`, `sku` (unique), `category`, `brand`, `images[]` (upload media), `shortSpecs` (text, hiện dòng Mono trên thẻ), `attrs[]` (`key`, `value`, `numValue?`), `specTable[]` (`label`, `value`), `description` (richText), `warrantyMonths`.
    - Giá: `price` (number, null nghĩa là liên hệ), `compareAtPrice?`, `contactForPrice` (bool).
    - Nhãn: `badges` (multi select `hot|new`), `isPrebuiltPc`, `priceTier?` (10/15/20/30).
    - Tồn kho: `stockQty` (default 0), `lowStockThreshold` (default 3), `allowPreorder`, `preorderDays` (default 3).
    - Khác: `soldCount` (readOnly), `status` (`draft|published`), `isSample` (bool, default false), `stockNote` (text, `virtual: true`, không lưu; là lý do khi sửa `stockQty`, dùng ở Task 6).
  - `audit-logs`: `user`, `collection`, `docId`, `operation`, `changedFields` (json), `createdAt`. Chỉ đọc được trong admin, không ai sửa hay xóa được.
  - `posts` (Góc tư vấn): `title`, `slug`, `excerpt`, `cover`, `content`, `status`.
  - `pages` (chính sách): `title`, `slug`, `content`.
  - `site-settings` (global):
    - Công ty: `legalName`, `brandName`, `taxCode`, `address`, `hotline`, `openingHours`, `boCongThuongUrl?`.
    - Zalo: `zaloPhone`, `zaloGreeting` (mặc định `Chào cửa hàng`), `ownerDisplayName` (dùng cho chữ trên nút, ví dụ "Hỏi {ownerDisplayName} qua Zalo"; bỏ trống thì hiện "Chat Zalo với cửa hàng").
    - Ngân hàng: `bank { bankId, accountNo, accountName }`.
    - Cờ cấu hình: `installmentEnabled` (default **false**).
    - Thông báo: `notifyEmail`.
  - Hook `auditLog`: `afterChange` và `afterDelete` gắn vào `products`, `orders`, `categories`, `site-settings`. Mỗi lần thay đổi tạo một bản ghi `audit-logs` với `req`. `changedFields` liệt kê tên field có giá trị khác `previousDoc`.
  - Hook `revalidateProduct`: `afterChange` của `products` và `categories` gọi `revalidateTag('products', 'max')` và `revalidateTag('product:'+slug, 'max')`. Được bỏ qua khi `req.context.skipRevalidate` (dùng lúc seed).
  - Access: đọc công khai `products`, `posts`, `pages` chỉ trả `status = published`. Thêm điều kiện `isSample = false` khi `process.env.SHOW_SAMPLE !== '1'`. Mọi thao tác ghi đều cần user.

- [ ] **Step 1: Viết test thất bại** (`catalog.int.spec.ts`):
  - Tạo product `name: 'Chuột Logitech G304'` thì `slug === 'chuot-logitech-g304'`.
  - `sku` trùng thì báo lỗi.
  - Đọc khi chưa đăng nhập (`overrideAccess: false`, không có user) không thấy bản `draft`, và không thấy bản `isSample` khi `SHOW_SAMPLE` không phải `'1'`.
  - Update `price` bằng một user thì sinh đúng 1 `audit-logs` có `changedFields` chứa `'price'` và `user` là user đó.
  - Ghi khi chưa đăng nhập bị từ chối.
  - `site-settings.installmentEnabled` mặc định là `false`.
- [ ] **Step 2:** Chạy `pnpm test:int`. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt collection, global và hook. Chạy `pnpm generate:types`.
- [ ] **Step 4:** Chạy `pnpm test:int`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(cms): catalog collections, settings, audit log`

---

### Task 6: Đơn hàng, tồn kho đơn giản, đặt hàng và báo đơn

**Files:**
- Create: `web/src/collections/{Orders,StockMovements,Inquiries}.ts`, `web/src/hooks/orderStock.ts`
- Create: `web/src/lib/notify/{zaloBot,email,notifyNewOrder}.ts`
- Create: `web/src/endpoints/{checkout,orderLookup,inquiry}.ts` (Payload custom endpoints, gắn vào collection `orders`/`inquiries`)
- Test: `web/tests/int/orders.int.spec.ts`, `web/tests/unit/notify.spec.ts`

**Interfaces:**
- Consumes: Task 3 (`canTransition`, `stockEffect`, `generateOrderCode`, `computeTotals`, `normalizePhoneVN`), Task 4 (`buildZaloOrderText`), Task 5 (`products`, `site-settings`).
- Produces:
  - `orders`:
    - Thông tin đơn: `code` (unique, tự sinh), `source` (`web|zalo|store`), `status` (`OrderStatus`, mặc định `new`).
    - Khách: `customerName`, `phone` (đã chuẩn hóa), `address?`, `note?`.
    - Thanh toán: `payment`.
    - Hàng: `lines[]` gồm `product` (rel), `nameSnapshot`, `unitPrice`, `qty`. Tổng: `subtotal`, `total`.
    - Giao hàng: `trackingCode?` (bắt buộc khi chuyển sang `shipping` nếu có `address`).
    - Báo đơn: `notifyStatus` (`pending|zalo_ok|email_only|failed`), `idempotencyKey` (unique, nullable).
    - Thời điểm: `confirmedAt?`, `cancelledAt?`.
  - `stock-movements`: `product`, `qtyChange` (âm là xuất), `reason` (`sale|cancel_restore|manual_adjust`), `order?`, `note?`, `user?`, `createdAt`. Không ai sửa hay xóa được.
  - Hook `orderStock` (`beforeChange` của `orders`, khi đổi `status`):
    - Gặp `!canTransition` thì throw `ValidationError` *"Không thể chuyển từ X sang Y"*.
    - Với mỗi dòng hàng, nếu `stockEffect` là `deduct` thì tạo movement `-qty` và cập nhật `product.stockQty` cùng `soldCount`; nếu là `restore` thì làm ngược lại.
    - Mọi lệnh chạy với `req` để nằm chung transaction. Tồn kho **được phép âm**, dashboard sẽ báo.
    - Sửa trực tiếp `products.stockQty` trong admin cũng sinh movement `manual_adjust`. Việc này nằm trong hook `beforeChange` của products, và bắt buộc có `stockNote`.
  - `POST /api/orders/checkout`:
    - Body `{ idempotencyKey: string(uuid); customerName: string(1..80); phone: string; address?: string(..300); note?: string(..500); payment: PaymentMethod; lines: { productId: string; qty: int 1..99 }[1..50]; website?: string }`. Trường `website` là honeypot, có giá trị thì trả 400.
    - Thành công trả `201 { code, total, payment, vietqrUrl? }`.
    - Lỗi trả `400 { fieldErrors?: Record<string,string>, lineErrors?: { productId: string; reason: 'not_found' | 'unavailable' | 'price_changed'; currentPrice?: number }[] }`.
    - Chặn spam: quá 5 đơn cùng `phone` trong 10 phút thì trả `429`.
    - Giá luôn lấy từ DB. Sản phẩm `contactForPrice` hoặc `price === null` vẫn đặt được với `unitPrice: 0`, và nội dung Zalo của dòng đó ghi "(báo giá sau)".
  - `GET /api/orders/lookup?phone=&code=`: trả `{ code, status, lines: {name, qty}[], total, createdAt }`, hoặc 404. Không trả địa chỉ. Quá 10 lần mỗi IP trong 10 phút thì trả 429.
  - `POST /api/inquiries`: body `{ type: 'build' | 'quote'; customerName; phone; budget?: number; needs?: string; items?: string }`. Lưu bản ghi và gọi `notifyNewInquiry`.
  - `sendZaloBot(text: string): Promise<{ ok: boolean; error?: string }>`. Nếu Task 1 chọn Telegram thì thay bằng `sendTelegram`, giữ nguyên chữ ký hàm.
  - `sendEmail(subject: string, text: string): Promise<{ ok: boolean }>`
  - `notifyNewOrder(order, settings): Promise<NotifyStatus>`. Chỉ endpoint checkout gọi hàm này, sau khi `payload.create` đã trả về, tức là transaction đã commit. **Không** đặt trong hook, vì hook chạy trước khi commit, và đơn do nhân viên tạo nhanh không cần báo. Hàm không bao giờ throw. Hàm luôn gửi email; Zalo gửi thành công thì trả `zalo_ok`, chỉ email thành công thì `email_only`, cả hai lỗi thì `failed`. Sau đó update `notifyStatus`.

- [ ] **Step 1: Viết test thất bại** (`orders.int.spec.ts`), mỗi ý là một `it`:
  - `checkout creates order with server prices`: client gửi kèm `unitPrice: 1` (bị bỏ qua), đơn lưu `unitPrice` bằng đúng giá trong DB và `total` đúng.
  - `rejects tampered price and unknown product`: `productId` không tồn tại cho `lineErrors[0].reason === 'not_found'`; sản phẩm `draft` cho `'unavailable'`; `qty: 0` và `qty: 100` cho 400.
  - `same idempotency key returns same order`: gọi 2 lần cùng key chỉ có 1 bản ghi, 2 response có cùng `code`.
  - `invalid phone returns field error`: `phone: '123'` cho `fieldErrors.phone`.
  - `confirm deducts stock once`: `stockQty` 5, đơn có `qty` 2, chuyển `new → confirmed` thì còn 3 và có 1 movement `sale -2`. Lưu lại đơn mà không đổi status thì vẫn còn 3.
  - `cancel after confirm restores stock`: còn 5 và có thêm movement `cancel_restore +2`. Chuyển `cancelled → confirmed` thì throw.
  - `confirm may go negative`: `stockQty` 0, `qty` 1 thì còn `-1`.
  - `manual stockQty edit logs movement`: thiếu `stockNote` thì báo lỗi, có `stockNote` thì sinh movement `manual_adjust`.
  - `lookup hides address and rejects wrong code`.
  - `rate limits checkout by phone`: lần gửi thứ 6 trong 10 phút nhận 429.
- [ ] **Step 2: Viết test thất bại** (`notify.spec.ts`, mock `fetch`):
  - `zalo failure falls back to email and records status`: Zalo trả 429, email ok, thì kết quả là `email_only`.
  - `zalo ok` thì `zalo_ok`.
  - Cả hai lỗi thì `failed`. Riêng trường hợp này, hàm không được throw.
- [ ] **Step 3:** Chạy `pnpm test:int` và `pnpm test:unit`. Kết quả mong đợi: FAIL.
- [ ] **Step 4:** Cài đặt. Validate body bằng zod.
  - Xử lý idempotency: tìm theo `idempotencyKey` trước khi tạo, và bắt lỗi unique để xử lý trường hợp hai request đến cùng lúc.
  - Giới hạn tần suất dùng truy vấn DB (đếm đơn hoặc lượt tra cứu trong 10 phút), không dùng bộ nhớ, vì Vercel serverless không chia sẻ bộ nhớ giữa các instance.
- [ ] **Step 5:** Chạy lại cả hai lệnh test. Kết quả mong đợi: PASS.
- [ ] **Step 6: Commit** `feat(orders): checkout, stock ledger, notifications`

---

### Task 7: Dữ liệu mẫu, xóa dữ liệu mẫu, kiểm tra trước ra mắt, Excel

**Files:**
- Create: `web/seed/products.sample.json` (khoảng 300 sản phẩm, đủ 6 nhóm danh mục ở spec §2, mỗi bản ghi có `imageUrls` trỏ ảnh chính thức của hãng)
- Create: `web/scripts/{seed-sample,purge-sample,check-launch}.ts`, `web/src/endpoints/excel.ts`, `web/src/app/(frontend)/nhanh/excel/page.tsx`
- Test: `web/tests/int/sample.int.spec.ts`, `web/tests/unit/excel.spec.ts`

**Interfaces:**
- Consumes: Task 5 (`products`, `categories`, `brands`, `media`).
- Produces:
  - `pnpm seed:sample`: tạo cây danh mục theo spec §2, gồm `filterDefinitions` cho từng danh mục lá:
    - laptop: `cpu`, `ram`, `storage`, `screen` (range, inch)
    - chuột: `connection`, `dpi` (range)
    - VGA: `chipset`, `vram`
    - màn hình: `size`, `panel`, `refresh` (range, Hz)
    - Các danh mục khác thì tối thiểu có hãng và giá.

    Lệnh này tạo hãng và sản phẩm với `isSample: true`, `status: 'published'`, tải ảnh vào `media`, đặt `req.context.skipRevalidate`. Chạy lại không tạo trùng (khớp theo `sku`).
  - `pnpm purge:sample`: xóa mọi bản ghi `isSample: true` cùng media của chúng. Không đụng bản ghi thật.
  - `pnpm check:launch`: exit 1 kèm số lượng nếu còn `isSample`, nếu `site-settings` thiếu `taxCode`, `zaloPhone`, `address` hoặc `bank.accountNo`, hoặc nếu `SHOW_SAMPLE === '1'`.
  - `rowToProduct(row: Record<string, unknown>): { data: ProductInput; errors: string[] }`: cột Excel `SKU | Tên | Danh mục | Hãng | Giá bán | Giá gốc | Tồn | Bảo hành (tháng) | Thông số ngắn | Trạng thái`. Ánh xạ cột thật sẽ chỉnh khi có file Excel thật.
  - `GET /api/products/export.xlsx` (cần đăng nhập) tải về các cột trên. `POST /api/products/import` (cần đăng nhập) nhận file `.xlsx`, chỉ cập nhật sản phẩm khớp `SKU`, và trả về `{ updated, created, errors: { row, message }[] }`. Tạo sản phẩm mới chỉ khi bật tùy chọn "Tạo mới nếu chưa có".
  - Trang `/nhanh/excel` (cần đăng nhập): có 2 nút, ở trên hiển thị kết quả nhập.

- [ ] **Step 1: Viết test thất bại:**
  - `rowToProduct`: giá dạng `'12.490.000'` hoặc `12490000` đều ra `12490000`; dòng thiếu SKU thì `errors` có `'Thiếu SKU'`.
  - Sau `seed` rồi `purge`, số `products` thật tạo trước đó không đổi và số bản mẫu về 0.
  - `check-launch` trả mã 1 khi còn bản mẫu.
- [ ] **Step 2:** Chạy test. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt và soạn `products.sample.json`. Model là mẫu có thật đang bán phổ biến ở Việt Nam, giá tham khảo. Mỗi danh mục lá có ít nhất 8 sản phẩm, có `attrs` khớp `filterDefinitions`. Có 4 PC dựng sẵn với `priceTier` 10, 15, 20, 30.
- [ ] **Step 4:** Chạy test. Kết quả mong đợi: PASS. Chạy `pnpm seed:sample` trên DB dev. Kết quả mong đợi: khoảng 300 sản phẩm hiện trong admin.
- [ ] **Step 5: Commit** `feat(data): sample seed, purge, launch check, excel import/export`

---

### Task 8: Khung trang bán hàng: header, mega menu, thanh dưới mobile, footer

**Files:**
- Create: `web/src/lib/data/{settings,categories,products}.ts`
- Create: `web/src/components/store/{Header,MegaNav,BottomBar,Footer,ZaloButton,Toaster,CartProvider}.tsx`
- Modify: `web/src/app/(frontend)/layout.tsx`
- Test: `web/tests/e2e/shell.spec.ts`

**Interfaces:**
- Consumes: Task 5 (settings, categories), Task 4 (`zaloChatUrl`, `buildZaloProductText`).
- Produces:
  - `getSettings()`, `getCategoryTree()`, `getListingProducts(categorySlug: string): Promise<ListingProduct[]>`, `getProductsByIds(ids: string[]): Promise<ListingProduct[]>` (chỉ trả sản phẩm đã đăng), `getProductBySlug(slug)`, `getSearchItems(): Promise<SearchItem[]>`. Tất cả có `'use cache'`, `cacheLife('max')` và `cacheTag('products')`/`cacheTag('settings')`.
  - `useCart(): { lines: { productId: string; qty: number }[]; add(id: string, qty?: number): void; setQty(id: string, qty: number): void; remove(id: string): void; clear(): void; count: number }`. Lưu ở `localStorage['qk-cart-v1']`. `qty` được kẹp trong khoảng 1..99.
  - `<ZaloButton text={string} label={string} variant="primary" | "secondary" />`: bấm vào thì `navigator.clipboard.writeText(text)`, sau đó `window.open(zaloChatUrl(settings.zaloPhone))`. Hiện toast "Đã sao chép, dán vào Zalo để gửi". Nếu clipboard lỗi thì hiện hộp chứa đoạn chữ để khách tự sao chép.
  - Header: logo chữ `Quốc Khánh` + `Computer` (màu `--c-accent-text`), nút tìm kiếm mở popover (Task 10), nút Zalo, giỏ có badge số lượng.
  - Mega menu: mở bằng hover hoặc click và focus, đóng bằng `Esc`. Hiệu ứng 180ms opacity + scale 0.97 từ vị trí nút; khi đã mở một menu thì chuyển sang menu khác hiện ngay không có hiệu ứng.
  - Thanh dưới mobile (`< 768px`): 4 mục Danh mục, Tìm kiếm, Zalo, Giỏ. Có `padding-bottom: env(safe-area-inset-bottom)`.
  - Footer: `legalName`, MST, địa chỉ, hotline, link chính sách, logo Bộ Công Thương khi có `boCongThuongUrl`.

- [ ] **Step 1: Viết test e2e thất bại** (`shell.spec.ts`), chạy trên dữ liệu đã seed với `SHOW_SAMPLE=1`:
  - Ở 390 và 1440: `document.documentElement.scrollWidth <= innerWidth`.
  - Footer chứa MST lấy từ settings.
  - Bấm Tab lần đầu thì focus vào skip link.
  - Ở 390 có thanh dưới với 4 nút, mỗi nút có `boundingBox().height >= 44`.
  - Mở mega menu "Laptop" rồi nhấn `Esc` thì menu đóng và focus quay lại nút.
  - `axe` không báo vi phạm mức `serious` hoặc `critical`.
- [ ] **Step 2:** Chạy `pnpm test:e2e shell`. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt theo design-plan §6.1 và token ở Task 2.
- [ ] **Step 4:** Chạy `pnpm test:e2e shell`. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(store): shell, nav, bottom bar, footer, cart state`

---

### Task 9: Trang danh mục, thẻ sản phẩm, bộ lọc

**Files:**
- Create: `web/src/app/(frontend)/[...category]/page.tsx`, `web/src/components/store/{ProductCard,FilterPanel,ActiveChips,SortSelect,Pagination}.tsx`
- Test: `web/tests/e2e/listing.spec.ts`

**Interfaces:**
- Consumes: `getListingProducts`, `getCategoryTree` (Task 8); `parseFilters`, `serializeFilters`, `applyFilters` (Task 4); `useCart` (Task 8).
- Produces:
  - `<ProductCard p={ListingProduct} />` theo design-plan §6.2.
  - Đường dẫn: `/laptop`, `/linh-kien/vga`… Danh mục có `theme: 'dark'` thì trang đặt `data-theme="dark"`.
  - Lọc chạy trên server từ `searchParams`. Đổi bộ lọc thì `router.replace` sang URL mới với `scroll: false`, và kết quả mờ dần trong 150ms.
  - Mobile: nút "Lọc (n)" mở bottom sheet, nút xác nhận ghi "Xem {total} sản phẩm".
  - Không có kết quả: hiện nút "Xóa bớt bộ lọc" và ZaloButton.

- [ ] **Step 1: Viết test e2e thất bại:**
  - Ở `/laptop`, chọn hãng ASUS thì URL có `brand=asus`, và mọi thẻ đều là ASUS.
  - Bấm back thì quay về danh sách không lọc và giữ vị trí cuộn.
  - Mở URL `?price=10000000-20000000&sort=price_asc` thì giá tăng dần, các sản phẩm "Liên hệ" nằm cuối.
  - Bộ lọc không có kết quả thì hiện nút "Xóa bớt bộ lọc".
  - Ở 390, nút "Lọc" mở dialog có `aria-modal`, `Esc` đóng được.
  - Một danh mục gaming có `html[data-theme=dark]`.
- [ ] **Step 2:** Chạy. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(store): category listing with url filters`

---

### Task 10: Trang chi tiết sản phẩm và tìm kiếm

**Files:**
- Create: `web/src/app/(frontend)/san-pham/[slug]/page.tsx`, `web/src/components/store/{Gallery,SpecTable,BuyBox,SearchPopover}.tsx`, `web/src/endpoints/searchIndex.ts`, `web/src/app/(frontend)/tim-kiem/page.tsx`
- Test: `web/tests/e2e/product-search.spec.ts`

**Interfaces:**
- Consumes: `getProductBySlug`, `getSearchItems`, `useCart`, `ZaloButton` (Task 8); `createSearch`, `buildZaloProductText` (Task 4); `getStockStatus` (Task 3).
- Produces:
  - Trang chi tiết theo design-plan §6.3.
    - Có `generateStaticParams` cho mọi sản phẩm đã đăng và `generateMetadata` (title, description, og image).
    - JSON-LD `Product` gồm `offers.price`, `priceCurrency: 'VND'`, `availability` lấy từ `StockStatus`.
    - Khối trả góp chỉ hiện khi `installmentEnabled`.
    - Mobile có thanh cố định với 2 nút Zalo và "Thêm vào giỏ".
  - Thêm vào giỏ: không mở ngăn kéo. Toast "Đã thêm {name} · Xem giỏ", số trên giỏ nảy scale 1→1.15→1 trong 250ms.
  - `GET /api/search-index` trả `SearchItem[]`, có cache theo tag `products`.
  - `SearchPopover`:
    - Mở bằng phím `/` (bỏ qua khi đang gõ trong ô nhập) hoặc bằng nút.
    - Mở bằng bàn phím thì không có hiệu ứng, bấm chuột thì 150ms.
    - Dùng combobox ARIA: `role="combobox"`, `aria-activedescendant`, mũi tên lên/xuống, `Enter` mở sản phẩm, `Esc` đóng.
    - Hiện tối đa 6 sản phẩm và 3 danh mục khớp. Lưu 5 từ khóa gần đây ở localStorage.
  - `/tim-kiem?q=` hiện toàn bộ kết quả dạng lưới thẻ.

- [ ] **Step 1: Viết test e2e thất bại:**
  - Trang sản phẩm có `script[type="application/ld+json"]`, parse ra `@type === 'Product'`.
  - Bấm "Thêm vào giỏ" thì badge tăng 1 và có toast.
  - Bấm nút Zalo thì clipboard (đã cấp quyền) chứa tên sản phẩm, và có popup mở `https://zalo.me/`.
  - Không thấy khối trả góp khi cờ đang tắt.
  - Nhấn `/`, gõ `chuot logitec`, mũi tên xuống, `Enter` thì vào trang `/san-pham/chuot-logitech-g304`.
- [ ] **Step 2:** Chạy. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(store): product page, search popover`

---

### Task 11: Giỏ hàng, đặt hàng, trang thành công, tra đơn

**Files:**
- Create: `web/src/components/store/{CartDrawer,CheckoutForm,VietQr}.tsx`, `web/src/app/(frontend)/{gio-hang,dat-hang,tra-don}/page.tsx`, `web/src/app/(frontend)/dat-hang/[code]/page.tsx`
- Test: `web/tests/e2e/checkout.spec.ts`

**Interfaces:**
- Consumes: `useCart` (Task 8), `POST /api/orders/checkout` và `GET /api/orders/lookup` (Task 6), `buildZaloOrderText`, `buildVietQrUrl` (Task 4), `ZaloButton` (Task 8).
- Produces:
  - Ngăn kéo giỏ hàng: trượt từ bên phải, trên mobile từ dưới lên. Mở 350ms, đóng 250ms, dùng `--ease-drawer`. Có `role="dialog"`, giữ focus bên trong, `Esc` đóng. Mobile vuốt xuống để đóng, tính theo vận tốc > 0.11.
  - Trang `/dat-hang`:
    - Lấy giá mới nhất bằng `getProductsByIds`. Dòng đổi giá hoặc bị ẩn thì báo phía trên form.
    - Form gồm `customerName` và `phone` (bắt buộc, `type="tel"`, `autocomplete="tel"`), "Thêm địa chỉ giao hàng" thu gọn, `payment` dạng 2 thẻ radio, `idempotencyKey` sinh một lần cho mỗi lần mở trang (`crypto.randomUUID()`), và honeypot `website` ẩn.
    - Kiểm tra lỗi khi rời ô. Khi gửi thì khóa nút và đổi nhãn thành "Đang gửi…". Lỗi từ server hiện dưới đúng ô. Có nhiều lỗi thì focus vào bản tóm tắt lỗi.
  - Trang `/dat-hang/[code]`:
    - Đọc qua lookup, `phone` lấy từ `sessionStorage` sau khi đặt.
    - Hiện mã đơn lớn. Nếu `bank_transfer` thì hiện ảnh VietQR với `alt` "Mã QR chuyển khoản {total} cho đơn {code}".
    - **Nút chính "Gửi đơn cho cửa hàng qua Zalo"** dùng `ZaloButton` với nội dung `buildZaloOrderText`, sau khi bấm đổi sang "Đã sao chép ✓".
    - Dòng phụ: "Cửa hàng sẽ gọi lại xác nhận trong giờ làm việc".
    - Đặt xong thì xóa giỏ.
  - Trang `/tra-don`: form SĐT + mã đơn, hiện trạng thái bằng chữ tiếng Việt: Mới, Đã chốt, Đang giao, Hoàn thành, Đã hủy.

- [ ] **Step 1: Viết test e2e thất bại:**
  - `full checkout cod`: thêm 2 sản phẩm, đặt hàng với SĐT `0905 123 456`. Trang thành công có mã dạng `QK\d{6}-[A-Z2-9]{4}`. DB (đọc qua lookup) có đơn đúng tổng tiền. Giỏ về 0.
  - `bank transfer shows vietqr`: thấy `img[src^="https://img.vietqr.io/"]`.
  - `double click submits once`: bấm nút gửi 2 lần liền nhau chỉ tạo 1 đơn.
  - `stale cart shows updated price`: đặt giỏ trong localStorage với một sản phẩm, rồi đổi giá trong DB qua API admin. Trang đặt hàng hiện giá mới và thông báo.
  - `invalid phone shows inline error`: lỗi nằm dưới ô SĐT và gắn bằng `aria-describedby`.
  - `order lookup`: SĐT đúng, mã sai thì báo "Không tìm thấy đơn".
- [ ] **Step 2:** Chạy. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(store): cart drawer, checkout, success handoff, order lookup`

---

### Task 12: Trang chủ, Build PC, báo giá sỉ, Góc tư vấn, giới thiệu, chính sách, SEO

**Files:**
- Create: `web/src/app/(frontend)/page.tsx`, `build-pc/page.tsx`, `tu-van/page.tsx`, `tu-van/[slug]/page.tsx`, `gioi-thieu/page.tsx`, `chinh-sach/[slug]/page.tsx`, `sitemap.ts`, `robots.ts`
- Create: `web/src/components/store/InquiryForm.tsx`
- Test: `web/tests/e2e/pages.spec.ts`

**Interfaces:**
- Consumes: `POST /api/inquiries` (Task 6), các hàm data (Task 8), `ProductCard` (Task 9).
- Produces:
  - Trang chủ gồm 8 section theo design-plan §5:
    - Hero có `h1` *"Laptop, PC và linh kiện, giao và lắp đặt tận nơi trong nội thành Đà Nẵng"*. Hành động chính là ô tìm kiếm lớn, hành động phụ là ZaloButton. Hero xuất hiện một lần, 400ms ease-out.
    - Khu Gaming có `data-theme="dark"`.
    - Ảnh chưa có thì để khung giữ chỗ có kích thước cố định, ghi trong `docs/assets-needed.md`.
  - `/build-pc`: 4 thẻ PC dựng sẵn theo `priceTier`, và `InquiryForm type="build"` (ngân sách, nhu cầu). Gửi thành công thì hiện ZaloButton với nội dung yêu cầu.
  - Danh mục cho khách sỉ: nút "Yêu cầu báo giá" mở `InquiryForm type="quote"`.
  - `sitemap.ts`: gồm mọi danh mục, sản phẩm đã đăng, bài viết, chính sách. `robots.ts`: chặn `/admin`, `/nhanh`, `/api`.

- [ ] **Step 1: Viết test e2e thất bại:**
  - Trang chủ có đúng một `h1` chứa "Đà Nẵng".
  - Ở 1440×900 hero nằm trọn trong màn hình đầu.
  - `/build-pc` gửi form ngân sách `15000000` thì hiện nút Zalo, và đọc lại qua admin API có 1 `inquiries`.
  - `/sitemap.xml` chứa `/san-pham/`.
  - Trang chính sách bảo hành trả 200.
  - `axe` trên trang chủ không có vi phạm mức `serious` hoặc `critical`.
- [ ] **Step 2:** Chạy. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(store): home, build pc, inquiries, content pages, seo`

---

### Task 13: Quản trị: dashboard, tạo đơn nhanh, đổi trạng thái một chạm

**Files:**
- Create: `web/src/components/admin/{DashboardBlocks,OrderStatusAction}.tsx`, `web/src/app/(frontend)/nhanh/tao-don/page.tsx`, `web/src/app/(frontend)/nhanh/layout.tsx`
- Modify: `web/src/payload.config.ts` (`admin.components.beforeDashboard`), `web/src/collections/Orders.ts` (gắn field UI `OrderStatusAction`)
- Test: `web/tests/int/dashboard.int.spec.ts`, `web/tests/e2e/staff.spec.ts`

**Interfaces:**
- Consumes: `orders`, `products`, `stock-movements` (Task 5–6); `nextStatus`, `computeTotals` (Task 3).
- Produces:
  - `getDashboardData(payload, now: Date): Promise<{ newOrders: number; notifyFailed: number; revenueToday: number; revenueMonth: number; lowStock: { id; name; stockQty }[]; topSellers: { id; name; qty }[] }>`.
    - Doanh thu tính trên đơn có trạng thái `confirmed`, `shipping` hoặc `completed`, theo `confirmedAt` giờ Việt Nam.
    - `lowStock` là sản phẩm có `stockQty <= lowStockThreshold`, tối đa 10, xếp tăng dần.
    - Top bán chạy tính trong tháng hiện tại, top 10.
  - `DashboardBlocks`: 4 khối theo spec §4, kèm một dòng cảnh báo khi `notifyFailed > 0`.
  - `OrderStatusAction`: nút "Chuyển sang {nhãn của nextStatus}" và nút "Hủy đơn" màu đỏ, đặt cách xa, có hộp xác nhận. Khi chuyển sang `shipping`, nếu đơn có `address` thì hỏi `trackingCode`.
  - `/nhanh/tao-don` (cần đăng nhập Payload, chưa đăng nhập thì chuyển về `/admin/login`):
    - Ô tìm sản phẩm lớn dùng `createSearch`, nút +/− số lượng, nguồn đơn `zalo|store`, tên và SĐT không bắt buộc.
    - Nút "Lưu và chốt" tạo đơn bằng Local API với `status: 'confirmed'`, nên trừ kho ngay qua hook.
    - Mục tiêu dưới 30 giây một đơn trên điện thoại.

- [ ] **Step 1: Viết test thất bại:**
  - `getDashboardData` trên dữ liệu đã dựng sẵn: 2 đơn `new`; 1 đơn `confirmed` hôm nay trị giá 990.000; 1 đơn `cancelled` (không được tính); 1 sản phẩm tồn 1 với ngưỡng 3. Các con số trả về phải khớp đúng.
  - e2e `staff`: đăng nhập, mở `/nhanh/tao-don` ở 390, tìm "G304", bấm + hai lần, "Lưu và chốt". Đơn mới có `source` khác `web`, status `confirmed`, tồn giảm 3.
- [ ] **Step 2:** Chạy. Kết quả mong đợi: FAIL.
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** Chạy. Kết quả mong đợi: PASS.
- [ ] **Step 5: Commit** `feat(admin): dashboard, quick order, one-tap status`

---

### Task 14: Triển khai và cổng kiểm tra trước ra mắt

**Files:**
- Create: `docs/deploy.md`, `web/tests/e2e/perf.spec.ts`
- Modify: `web/package.json` (script `verify` chạy lần lượt `test:unit`, `test:int`, `test:e2e`, `check:launch`)

**Interfaces:**
- Consumes: toàn bộ.
- Produces:
  - Môi trường production: Supabase (Postgres qua connection pooler, Storage bucket `media` public-read), Vercel (khai báo biến môi trường theo `.env.example`), Resend (domain gửi mail).
  - `docs/deploy.md` ghi các bước làm và **tên** biến môi trường, không ghi giá trị.

- [ ] **Step 1:** Viết `perf.spec.ts`: trang chủ và một trang sản phẩm khi bật throttle 4G (CDP `Network.emulateNetworkConditions`) có LCP < 2500ms và CLS < 0.1, đo bằng `PerformanceObserver`.
- [ ] **Step 2:** Tạo project Supabase và bucket, cấu hình `storage-s3`. Deploy lên Vercel preview với `SHOW_SAMPLE=1`. Chạy `pnpm test:e2e` với `BASE_URL` của bản preview. Kết quả mong đợi: PASS.
- [ ] **Step 3:** Tạo một đơn thật trên bản preview. Chủ cửa hàng phải nhận được tin qua Zalo Bot (hoặc kênh đã chọn ở Task 1), và email dự phòng phải đến.
- [ ] **Step 4:** **Chỉ làm khi đã có Excel thật.** Chạy `pnpm purge:sample`, nhập Excel thật, điền `site-settings`, bỏ `SHOW_SAMPLE`, rồi chạy `pnpm check:launch`. Kết quả mong đợi: exit 0. Chưa đạt bước này thì **không** trỏ tên miền vào.
- [ ] **Step 5: Commit** `chore: deploy docs, perf check, verify script`

---

## Lịch dự kiến (5–6 tuần)

| Tuần | Task |
|---|---|
| 1 | 1 (chạy song song, mất 8 ngày chờ) · 2 · 3 · 4 |
| 2 | 5 · 6 |
| 3 | 7 · 8 |
| 4 | 9 · 10 |
| 5 | 11 · 12 |
| 6 | 13 · 14 |

## Ngoài phạm vi đợt 1 (spec §6)

Phiếu nhập/xuất, giá vốn, serial/bảo hành, nhà cung cấp, công nợ, lãi gộp, trang tra bảo hành, bot AI, Zalo OA/ZBS, build PC có kiểm tra tương thích, cổng thanh toán. Riêng `stock-movements` ở Task 6 là nền dữ liệu cho phần phiếu kho ở đợt 2.
