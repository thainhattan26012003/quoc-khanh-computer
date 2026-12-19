# Kho và giá vốn (đợt 2, phần 1): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kế toán ghi phiếu kho (tồn đầu kỳ, nhập mua, trả NCC, khách trả, xuất hủy, kiểm kê) trong admin, hệ thống tính giá vốn bình quân liên hoàn cho mọi lần xuất kể cả đơn bán, in được phiếu, và tải được nhập–xuất–tồn, thẻ kho, lãi gộp, bảng kê hóa đơn mua vào bằng Excel.

**Architecture:** Sổ kho `stock-movements` (đã có) thành nguồn sự thật duy nhất cho số lượng và giá trị. Một hàm thuần `replayChain` tính lại chuỗi dòng sổ của một sản phẩm theo thời điểm phát sinh; một service `recordMovements` khóa sản phẩm, ghi dòng, chạy `replayChain` từ dòng sớm nhất bị ảnh hưởng và cập nhật `stockQty`, `stockValue`, `avgCost` trong cùng transaction. Phiếu kho là collection Payload mới, ghi sổ và hủy qua endpoint riêng. Báo cáo là hàm thuần trên dòng sổ, hiện ở `/nhanh/bao-cao` và xuất Excel bằng exceljs.

**Tech Stack:** Next.js 16.4.6, Payload 3.96.0 (`@payloadcms/db-postgres`, drizzle `sql`), exceljs, Vitest (unit + int), Playwright. Không thêm thư viện.

**Spec:** [docs/superpowers/specs/2026-12-19-kho-ke-toan-design.md](../specs/2026-12-19-kho-ke-toan-design.md) (đọc trước, nhất là "Quy tắc tính giá trị"). Nguồn: [docs/research-kho-ke-toan.md](../../research-kho-ke-toan.md). Spec gốc: [docs/spec.md](../../spec.md) §4.

## Global Constraints

- Code ở `p:\ba\web`. Nhánh `kho-gia-von` cắt từ `main`. Commit message tiếng Việt như lịch sử repo, kết thúc bằng dòng `Co-Authored-By` theo cấu hình phiên.
- Mọi thay đổi tồn đi qua `recordMovements` hoặc `reverseVoucherMovements` (Task 3). Không code nào khác ghi `products.stock_qty`, `stock_value`, `avg_cost`.
- Không xóa dòng sổ kho, không xóa phiếu đã ghi sổ hay đã hủy (Luật Kế toán Điều 27.4, lưu 10 năm). Hủy = đánh dấu `cancelled` + dòng đảo. Tính lại giá vốn và mọi báo cáo lọc `cancelled = false`.
- Khóa dòng sản phẩm theo id tăng dần, chế độ `FOR NO KEY UPDATE`, như `src/hooks/lockRows.ts`. Không dùng `payload.update` để đổi tồn (lý do ghi ở đầu `src/hooks/adjustStock.ts`).
- Tiền: `valueChange`, `valueAfter`, `cogsAdjust`, `stockValue`, tổng phiếu là số nguyên đồng. Làm tròn nửa lên **trên giá trị dương rồi gắn dấu** (`Math.round(-2.5)` là -2, sai). `unitCost`, `avgAfter`, `avgCost` giữ tối đa 2 số lẻ khi lưu.
- Giờ Việt Nam (UTC+7, không đổi giờ mùa). Dùng lại `vnBoundaries` trong `src/lib/admin/dashboard.ts`; ngày dạng `YYYY-MM-DD` theo giờ VN.
- `stockQty`, `avgCost`, `stockValue`, `soldCount` không bao giờ ra REST/GraphQL công khai: field `access.read: staffOrServer`. `site-settings.lockedThrough` chỉ nhân viên đọc.
- Schema đổi thì: `pnpm payload migrate:create <tên>`, `pnpm generate:types`, `pnpm check:migrations`. Thêm component admin thì `pnpm generate:importmap`.
- CSDL dev dùng chung: `next dev` đẩy schema của nhánh đang chạy vào `qk-postgres-dev`. Không chạy dev nhánh này khi một phiên khác đang dùng DB dev cho nhánh khác; muốn xem nhánh cũ thì chạy với `PAYLOAD_MIGRATING=true`.
- e2e: `E2E_PORT` mặc định 3100; cổng bận thì chạy với `E2E_PORT=3200`.
- Chữ hiển thị (đúng từng chữ): loại phiếu "Tồn đầu kỳ", "Nhập mua", "Trả nhà cung cấp", "Khách trả hàng", "Xuất hủy", "Kiểm kê"; trạng thái "Nháp", "Đã ghi sổ", "Đã hủy"; nút "Ghi sổ", "Hủy phiếu", "In phiếu", "Chép thành phiếu mới"; lỗi "Phiếu đã ghi sổ", "Phiếu đã ghi sổ, không sửa được. Hủy phiếu rồi chép thành phiếu mới.", "Ngày chứng từ đã khóa sổ (đến {dd/mm/yyyy})", "Ngày chứng từ không được sau hôm nay", "Cần lý do hủy phiếu", "Tồn kho chỉ đổi qua phiếu kho", "Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê.", "Chỉ khóa sổ được đến hôm qua".
- Đơn vị tính in trên phiếu: "Cái" (sản phẩm chưa có trường đơn vị).

## Review Focus

1. **Bấm "Ghi sổ" hai lần, hoặc hai người cùng ghi một phiếu.** Chỉ ghi một lần; lần sau nhận 409 "Phiếu đã ghi sổ", số dòng sổ không đổi. Test ở Task 4.
2. **Bán hàng đặt trước khi tồn 0, sau đó mới nhập hàng.** Dòng nhập mang `cogsAdjust` để giá trị tồn = số tồn × giá nhập; lãi gộp có dòng "Điều chỉnh giá vốn tồn âm". Test ở Task 1, 3, 9.
3. **Phiếu lùi ngày chen trước một đơn đã bán và trước một phiếu kiểm kê.** Giá vốn đơn tính lại, số chênh kiểm kê tính lại, dòng có ngày ≤ ngày khóa sổ không đổi. Test ở Task 3, 4.
4. **Hủy phiếu nhập rồi chép thành phiếu mới y hệt và ghi sổ.** Tồn, giá trị tồn và giá vốn các đơn sau đó y như trước khi hủy; dòng sổ gốc và dòng đảo vẫn còn trong CSDL. Test ở Task 4.
5. **File Excel kiểm kê có SKU lạ, số đếm âm, chữ, SKU trùng; ô số đếm để trống.** Ô trống bỏ qua dòng đó; mọi lỗi khác báo số dòng và không tạo phiếu nào. Test ở Task 6.

---

### Task 1: Hàm thuần tính giá vốn

**Files:**
- Create: `src/lib/inventory/valuation.ts`, `tests/unit/valuation.spec.ts`
- Modify: `docs/spec.md` (§4: thêm một dòng trỏ tới design 2026-12-19, sửa "Không làm" bỏ hóa đơn điện tử, ghi serial để sau)

**Interfaces:**
- Produces:
  - `type MovementKind = 'opening' | 'purchase' | 'purchase_return' | 'customer_return' | 'write_off' | 'stocktake' | 'sale' | 'cancel_restore' | 'manual_adjust'`
  - `type ChainRow = { id: number; kind: MovementKind; occurredAt: string; qtyChange: number; targetQty: number | null; unitCost: number | null; orderId: number | null }` (`qtyChange` bị bỏ qua với `opening`, `stocktake`: tính từ `targetQty`; `unitCost` chỉ đọc với `opening`, `purchase`, `purchase_return`).
  - `type Balance = { qty: number; value: number; avg: number }` (`avg` là giá bình quân gần nhất, giữ nguyên khi tồn ≤ 0).
  - `type OrderCost = Map<number, { qty: number; value: number }>` (mỗi đơn: số đã bán ròng và giá vốn của số đó, cho sản phẩm này).
  - `type Costed = { id: number; qtyChange: number; unitCost: number; valueChange: number; cogsAdjust: number; qtyAfter: number; valueAfter: number; avgAfter: number; costMissing: boolean }`
  - `sortChain(rows: ChainRow[]): ChainRow[]`: theo `occurredAt` rồi `id`.
  - `replayChain(start: Balance, orderCost: OrderCost, rows: ChainRow[]): { rows: Costed[]; end: Balance; orderCost: OrderCost }`: áp đúng bảng "Loại phiếu" và 5 quy tắc của spec. `orderCost` đầu vào không bị sửa (chép rồi cập nhật).
  - `roundVnd(x: number): number` = `Math.sign(x) * Math.round(Math.abs(x))`. Task 2 và Task 9 dùng lại.

- [ ] **Step 1: Viết `tests/unit/valuation.spec.ts`.** Mỗi case dựng `rows` rồi so `rows[i]` bằng `toMatchObject`:
  - Bình quân: start `{0,0,0}`; purchase 10 @ 100000; purchase 10 @ 120000; sale −5 → dòng bán `valueChange: -550000, qtyAfter: 15, valueAfter: 1650000, unitCost: 110000`.
  - Xuất hết dồn lẻ: purchase 2 @ 100000; purchase 1 @ 100001; ba lần sale −1 → `valueChange` lần lượt `-100000, -100001, -100000`, dòng cuối `valueAfter: 0`.
  - Tồn âm chưa có giá: sale −2 → `{ unitCost: 0, valueChange: 0, costMissing: true, qtyAfter: -2 }`; purchase 5 @ 200000 → `{ valueChange: 1000000, cogsAdjust: -400000, valueAfter: 600000, avgAfter: 200000 }`.
  - Tồn âm có giá cũ: purchase 1 @ 100000; sale −3 → `{ valueChange: -300000, qtyAfter: -2, valueAfter: -200000, costMissing: false }`; purchase 4 @ 150000 → `{ valueChange: 600000, cogsAdjust: -100000, valueAfter: 300000 }`.
  - Hoàn theo giá vốn đơn: purchase 10 @ 100000; sale −2 order 7; purchase 10 @ 130000; cancel_restore +2 order 7 → `{ valueChange: 200000, qtyAfter: 20, valueAfter: 2300000, avgAfter: 115000 }`; `orderCost.get(7)` sau cùng `{ qty: 0, value: 0 }`.
  - Kiểm kê đặt số: purchase 10 @ 100000 (t1); purchase 5 @ 100000 (t2); stocktake target 8 (t3) → `{ qtyChange: -7, valueChange: -700000, qtyAfter: 8 }`; bỏ dòng t2 thì `qtyChange: -2`.
  - Kiểm kê thừa: purchase 10 @ 100000; stocktake target 12 → `{ qtyChange: 2, valueChange: 200000 }`.
  - Đầu kỳ đặt lại: start `{ qty: 3, value: 0, avg: 0 }`; opening target 5 @ 90000 → `{ qtyChange: 2, valueChange: 450000, valueAfter: 450000, avgAfter: 90000, costMissing: false }`.
  - Trả NCC theo giá nêu: purchase 10 @ 100000; purchase 10 @ 120000; purchase_return −5 @ 120000 → `{ valueChange: -600000, qtyAfter: 15, valueAfter: 1600000 }`, `avgAfter` ≈ 106666.67 (`toBeCloseTo(106666.67, 2)`).
  - Dòng cũ không giá: manual_adjust +3 khi avg 0 → `{ valueChange: 0, costMissing: true }`.
  - `sortChain([{id:5,t2},{id:3,t1},{id:4,t1}])` → id `[3,4,5]`.
  - Bất biến: với mỗi case, `start.qty + Σ qtyChange = end.qty` và `start.value + Σ(valueChange + cogsAdjust) = end.value`.
- [ ] **Step 2:** `pnpm test:unit -- valuation`. Kỳ vọng: FAIL (module chưa có).
- [ ] **Step 3:** Viết `valuation.ts` theo Interfaces.
- [ ] **Step 4:** `pnpm test:unit -- valuation`. Kỳ vọng: PASS.
- [ ] **Step 5:** Sửa `docs/spec.md` §4 như ghi ở Files. Commit "Hàm tính giá vốn bình quân liên hoàn cho sổ kho".

### Task 2: Schema: nhà cung cấp, phiếu kho, cột giá trị trên sổ kho, sản phẩm, đơn, khóa sổ

**Files:**
- Create: `src/collections/Suppliers.ts`, `src/collections/InventoryVouchers.ts`, `src/hooks/voucherGuards.ts`, `src/lib/inventory/voucherTypes.ts`, `src/lib/inventory/vat.ts`, migration `src/migrations/<ts>_kho_gia_von.ts` (+ `.json`), `tests/int/khoSchema.int.spec.ts`, `tests/unit/vat.spec.ts`
- Modify: `src/collections/StockMovements.ts`, `src/collections/Products.ts`, `src/collections/Orders.ts`, `src/globals/SiteSettings.ts`, `src/hooks/orderStock.ts` (chụp `vatRate`), `src/payload.config.ts`, `src/payload-types.ts`

**Interfaces:**
- Consumes: `MovementKind` (Task 1).
- Produces trong `voucherTypes.ts`:
  - `type VoucherType = 'opening' | 'purchase' | 'purchase_return' | 'customer_return' | 'write_off' | 'stocktake'`
  - `VOUCHER_TYPES: Record<VoucherType, { prefix: 'DK'|'NM'|'TL'|'KT'|'XH'|'KK'; label: string; kind: MovementKind; direction: 'in' | 'out' | 'set' }>` (DK, KK là `set`; NM, KT là `in`; TL, XH là `out`; nhãn đúng như Global Constraints).
  - `VOUCHER_STATUS_LABEL = { draft: 'Nháp', posted: 'Đã ghi sổ', cancelled: 'Đã hủy' }`
- Produces trong `vat.ts`: `type VatRow = { from: string; rate: number }` (`from` là `YYYY-MM-DD`); `vatRateOn(rows: VatRow[], at: Date): number`: hàng có `from` lớn nhất ≤ ngày VN của `at`; bảng rỗng hoặc chưa tới hàng nào thì 10.
- Produces trong `voucherGuards.ts`: `voucherBeforeChange` (với `operation === 'update'` và `originalDoc.status !== 'draft'` mà không có `req.context.voucherService === true` → `ValidationError` "Phiếu đã ghi sổ, không sửa được. Hủy phiếu rồi chép thành phiếu mới."; điền `vatRate` trống của dòng NM/TL bằng thuế suất sản phẩm, trống thì `vatRateOn(bảng, docDate)`; tính tổng tiền) và `voucherBeforeDelete` (`status !== 'draft'` → lỗi, kể cả khi `overrideAccess`). Phải dùng hook vì Local API bỏ qua access.
- Collection `suppliers`: `name` (bắt buộc), `taxCode`, `phone`, `address`, `note`. Access: cả 4 thao tác `loggedIn`. Hook audit như `Brands`. `admin.group: 'Kho'`.
- Collection `inventory-vouchers` (`admin.group: 'Kho'`, `useAsTitle: 'code'`, `disableDuplicate: true`): `code` (text, unique, readOnly, không bắt buộc: gán lúc ghi sổ), `type` (select bắt buộc), `status` (select, mặc định `draft`, readOnly), `docDate` (date `dayOnly`, bắt buộc, mặc định hôm nay), `supplier` (rel `suppliers`, hiện khi NM/TL), `invoiceSymbol`, `invoiceNo`, `invoiceDate` (hiện khi NM/TL), `sourceVoucher` (rel `inventory-vouchers`, hiện khi TL), `order` (rel `orders`, hiện khi KT), `reason` (textarea, hiện khi XH), `lines` (array, tối thiểu 1: `product` rel bắt buộc, `qty` number, `unitCost` number hiện khi DK/NM/TL, `vatRate` number hiện khi NM/TL, không mặc định, `note`), `amount`, `vatAmount`, `total` (readOnly, tính ở `beforeChange`: `amount = Σ roundVnd(qty × unitCost)`, `vatAmount = Σ theo thuế suất roundVnd(tiền của thuế suất × rate / 100)`), `postedAt`, `postedBy`, `cancelledAt`, `cancelledBy`, `cancelReason` (readOnly). `lines.vatRate` để trống thì hook điền. Access: `read`, `create` = `loggedIn`; `update`, `delete` = `({ req }) => req.user ? { status: { equals: 'draft' } } : false` (lớp chặn thứ hai cho REST và admin; khóa thật là `voucherGuards`). Hook: `voucherBeforeChange`, `voucherBeforeDelete`, audit.
- `stock-movements` thêm: `voucher` (rel `inventory-vouchers`, index), `occurredAt` (date, bắt buộc, index), `targetQty`, `unitCost`, `valueChange`, `cogsAdjust`, `qtyAfter`, `valueAfter`, `avgAfter` (number), `costMissing` (checkbox), `cancelled` (checkbox, index, mặc định false), `reverses` (rel `stock-movements`). `reason` thêm 6 giá trị `opening` "Tồn đầu kỳ", `purchase` "Nhập mua", `purchase_return` "Trả nhà cung cấp", `customer_return` "Khách trả hàng", `write_off` "Xuất hủy", `stocktake` "Kiểm kê". `admin.group: 'Kho'`, cột mặc định `occurredAt, product, reason, qtyChange, valueChange, qtyAfter`.
- `products` thêm `avgCost` "Giá vốn bình quân", `stockValue` "Giá trị tồn" (number, readOnly, `access: { read: staffOrServer, create: () => false, update: () => false }`), `vatRate` "Thuế suất GTGT (%)" (number, không mặc định, trống hoặc 0, 5, 8, 10; `admin.description: 'Để trống thì theo bảng thuế suất trong Cài đặt'`). `stockQty`: `admin.readOnly`, `admin.description: 'Chỉ đổi qua phiếu kho (Kho → Phiếu kho)'`, field access `create`/`update` `() => false` (vẫn `read: staffOrServer`). Bỏ field `stockNote`. `admin.listSearchableFields: ['name', 'sku']`.
- `orders.lines` thêm `vatRate` (number, readOnly). `orderBeforeChange` điền cho dòng chưa có: `product.vatRate ?? vatRateOn(bảng, now)`. Dòng đã có thì giữ nguyên.
- `site-settings` thêm `lockedThrough` "Khóa sổ đến hết ngày" (date `dayOnly`, `access.read` nhân viên, validate: rỗng hoặc < hôm nay giờ VN, sai thì "Chỉ khóa sổ được đến hôm qua") và `vatRates` "Bảng thuế suất GTGT mặc định" (array `{ from: date dayOnly, rate: number }`, `access.read` nhân viên).
- Migration: phần tự sinh, nối thêm SQL backfill (chạy theo thứ tự):
  1. `UPDATE stock_movements SET occurred_at = created_at WHERE occurred_at IS NULL`
  2. Với sản phẩm có `SUM(qty_change) <> stock_qty` (kể cả sản phẩm chưa có dòng nào nhưng `stock_qty <> 0`): chèn một dòng `reason = 'manual_adjust'`, `qty_change = stock_qty - tổng`, `note = 'Đối chiếu khi chuyển đổi'`, `occurred_at = now()`.
  3. `qty_after` = tổng cộng dồn `qty_change` theo `(occurred_at, id)` trong từng sản phẩm; `unit_cost`, `value_change`, `cogs_adjust`, `value_after`, `avg_after` = 0; `cost_missing = true`.
  4. `products`: `stock_value = 0`, `avg_cost = 0`, `vat_rate` để null. `orders_lines.vat_rate` null thì điền 8 cho đơn tạo từ 01/07/2025 đến hết 31/12/2026 giờ VN, 10 cho đơn khác. `cancelled = false` cho mọi dòng sổ cũ.
  5. `site_settings.vat_rates`: hai hàng `{ from: '2025-07-01', rate: 8 }`, `{ from: '2027-01-01', rate: 10 }` (NĐ 174/2025; mốc 2027 là suy ra, chủ sửa nếu có văn bản gia hạn).

- [ ] **Step 1a: Viết `tests/unit/vat.spec.ts`:** với bảng migration, `vatRateOn(bảng, new Date('2026-12-31T16:59:59Z'))` (23:59 ngày 31/12 giờ VN) → 8; `new Date('2026-12-31T17:00:00Z')` (00:00 ngày 01/01/2027 giờ VN) → 10; `new Date('2025-06-30T12:00:00Z')` → 10; bảng rỗng → 10.
- [ ] **Step 1b: Viết `tests/int/khoSchema.int.spec.ts`:**
  - Tạo nhà cung cấp và phiếu NM nháp 1 dòng (2 × 1.000.000, thuế 10) bằng local API có `user` → `{ status: 'draft', amount: 2000000, vatAmount: 200000, total: 2200000 }`, `code` rỗng.
  - Phiếu 2 dòng thuế 10 (2 × 1.000.000) và 8 (1 × 500.000) → `{ amount: 2500000, vatAmount: 240000 }`. Dòng để trống thuế suất → hook điền `vatRateOn(bảng, docDate)`.
  - Phiếu đang `posted` (đặt bằng `overrideAccess` + `context: { voucherService: true }`): cập nhật bằng `overrideAccess: true` không có context → lỗi "Phiếu đã ghi sổ, không sửa được…"; xóa bằng `overrideAccess: true` → lỗi; cập nhật với `user`, `overrideAccess: false` → lỗi.
  - Mở rộng test "public REST and GraphQL reads never expose stockQty or soldCount" trong `tests/int/hardening.int.spec.ts`: thêm `avgCost`, `stockValue` vào cả hai vòng kiểm (không có trong doc, lọc theo field thì lỗi).
  - `payload.update` sản phẩm với `user`, không `overrideAccess`, `data: { stockQty: 99 }` → tồn không đổi.
  - Đơn mới có dòng thiếu `vatRate`: sản phẩm `vatRate: 5` → dòng lưu 5; sản phẩm để trống → dòng lưu `vatRateOn(bảng đọc từ site-settings, new Date())` (tính trong test, không viết cứng 8 hay 10, để test không hỏng sau 01/01/2027).
  - `site-settings.lockedThrough` = hôm nay → lỗi "Chỉ khóa sổ được đến hôm qua"; = hôm qua → lưu được (cuối test đặt lại `null`).
- [ ] **Step 2:** `pnpm test:unit -- vat` và `pnpm test:int -- khoSchema`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết collections, hook, `vat.ts`, sửa các file ở Files, thêm vào `payload.config.ts`. Tạo migration, nối SQL backfill, `pnpm generate:types`. Sửa các test cũ đang sửa `stockQty` qua `payload.update` hay dùng `stockNote` cho khớp quy tắc mới (tạo sản phẩm có `stockQty` bằng `overrideAccess` vẫn được).
- [ ] **Step 4:** `pnpm test:unit -- vat`, `pnpm test:int -- khoSchema`, rồi `pnpm test:unit`, `pnpm check:migrations`. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit "Schema kho: nhà cung cấp, phiếu kho, giá trị trên sổ kho, thuế suất, khóa sổ".

### Task 3: Service sổ kho và nối đơn hàng

**Files:**
- Create: `src/lib/inventory/ledger.ts`, `src/lib/inventory/errors.ts`, `src/lib/inventory/tx.ts`, `tests/int/ledger.int.spec.ts`
- Modify: `src/hooks/orderStock.ts`, `src/hooks/productStock.ts`, `src/endpoints/excel.ts` (đổi `adjustStock` sang `recordMovements` kind `manual_adjust`, giữ hành vi đến Task 6)
- Delete: `src/hooks/adjustStock.ts` (chuyển `dbOf` sang `ledger.ts`, sửa import ở `lockRows.ts`)

**Interfaces:**
- Consumes: `replayChain`, `sortChain`, các type (Task 1); field mới (Task 2).
- Produces:
  - `class InventoryError extends Error { status: 400 | 409 }` trong `errors.ts`.
  - `inTransaction<T>(req: PayloadRequest, fn: (txReq: PayloadRequest) => Promise<T>): Promise<T>` trong `tx.ts`: `createLocalReq({ user, context }, payload)` + `initTransaction` / `commitTransaction` / `killTransaction`, như `updateRow` trong `excel.ts`.
  - `dbOf(req)` (chuyển từ `adjustStock.ts`, giữ nguyên).
  - `type NewMovement = { product: number; kind: MovementKind; occurredAt: string; qtyChange?: number; targetQty?: number; unitCost?: number; order?: number; voucher?: number; note?: string; importRef?: string }`
  - `recordMovements(req: PayloadRequest, moves: NewMovement[]): Promise<void>`: chạy trong transaction của `req`. (1) `assertOpen` với `occurredAt` sớm nhất; (2) khóa các sản phẩm theo id tăng dần `FOR NO KEY UPDATE`; (3) tạo các dòng sổ (`payload.create`, `overrideAccess`, `user` từ `req`); (4) `revalue` từng sản phẩm từ khóa `(occurredAt, id)` sớm nhất của dòng mới; (5) với `sale`, `cancel_restore`, `customer_return`: `sold_count = GREATEST(0, sold_count - qtyChange)`; (6) revalidate tag sản phẩm như `adjustStock` đang làm (bỏ qua khi `req.context.skipRevalidate`).
  - `reverseVoucherMovements(req: PayloadRequest, voucherId: number): Promise<void>`: khóa sản phẩm, `assertOpen` với `occurredAt` sớm nhất của các dòng của phiếu. Đặt `cancelled = true` cho các dòng đó. Với mỗi dòng, tạo một dòng đảo: cùng `product`, `reason`, `voucher`, `order`, `occurredAt`; `qtyChange`, `valueChange`, `cogsAdjust` bằng số âm của dòng gốc lúc đó; `reverses` = id dòng gốc; `cancelled = true`. Sau đó `revalue` từ khóa của dòng gốc sớm nhất. Không xóa dòng nào.
  - `assertOpen(req: PayloadRequest, occurredAt: string): Promise<void>`: ngày VN của `occurredAt` ≤ `lockedThrough` thì `InventoryError(400, 'Ngày chứng từ đã khóa sổ (đến dd/mm/yyyy)')`.
  - `revalue` (nội bộ, chỉ đọc và ghi dòng `cancelled = false`): số dư đầu = `qtyAfter`, `valueAfter`, `avgAfter` của dòng cuối có khóa < khóa bắt đầu (không có thì 0); `orderCost` đầu = tổng `qtyChange`, `valueChange` theo đơn của các dòng trước đó thuộc những đơn có mặt trong đoạn tính lại (một câu SQL); `replayChain`; ghi lại các dòng có số khác (một `UPDATE … FROM (VALUES …)`); `UPDATE products SET stock_qty, stock_value, avg_cost` theo `end`. Trước khi ghi, nếu có dòng đổi số mà ngày ≤ `lockedThrough` thì ném lỗi khóa sổ.
- `orderAfterChange`: giữ cách tính chênh lệch hiện tại, gom thành một lần `recordMovements` với `occurredAt = new Date().toISOString()`, `kind` `sale` (chênh âm) hoặc `cancel_restore` (chênh dương), `order: doc.id`.
- `productStock.ts`: `beforeChange` với `operation === 'update'` mà `stockQty` khác bản cũ thì `ValidationError` "Tồn kho chỉ đổi qua phiếu kho" (field access đã lọc đầu vào của nhân viên, nên lỗi này chỉ bắt code server). `afterChange` với `create` và `stockQty ≠ 0` (seed, test, script) → `recordMovements` kind `opening`, `targetQty = stockQty`, `unitCost = 0`, `note: 'Tồn ban đầu'`.

- [ ] **Step 1: Viết `tests/int/ledger.int.spec.ts`** (sản phẩm tạo với `stockQty: 0`; dòng nhập ghi thẳng bằng `inTransaction` + `recordMovements` kind `purchase`):
  - Nhập 10 @ 100000 → chốt đơn 2 cái → dòng `sale` có `{ unitCost: 100000, valueChange: -200000 }`; sản phẩm `{ stockQty: 8, stockValue: 800000, avgCost: 100000 }`.
  - Số liệu case "Hoàn theo giá vốn đơn" của Task 1 qua đơn thật (chốt, nhập 10 @ 130000, hủy đơn) → sản phẩm `{ stockQty: 20, stockValue: 2300000 }`.
  - Lùi ngày: nhập 10 @ 100000 lúc hôm nay −3 ngày; chốt đơn 2 cái (bây giờ); ghi nhập 10 @ 130000 lúc hôm nay −2 ngày → dòng bán đổi thành `valueChange: -230000`; sản phẩm `{ stockQty: 18, stockValue: 2070000 }`.
  - Tồn âm: sản phẩm `allowPreorder`, chốt đơn 2 cái khi tồn 0 → dòng bán `costMissing: true`; nhập 5 @ 200000 → dòng nhập `cogsAdjust: -400000`, sản phẩm `{ stockQty: 3, stockValue: 600000 }`.
  - Khóa sổ: `lockedThrough` = hôm nay −5; `recordMovements` lúc hôm nay −6 → lỗi chứa "đã khóa sổ", không có dòng mới. Cuối test đặt lại `null`.
  - Bất biến sau mỗi test (chỉ tính dòng `cancelled = false`): `Σ qtyChange = stockQty`, `valueAfter` của dòng cuối = `stockValue`.
  - Sửa `stockQty` bằng `payload.update` + `overrideAccess` → lỗi "Tồn kho chỉ đổi qua phiếu kho".
  - Đảo: ghi hai dòng `purchase` gắn một `voucher` (tạo phiếu nháp làm chỗ gắn), chốt đơn 2 cái, rồi `reverseVoucherMovements` → hai dòng gốc `cancelled: true`, có hai dòng `reverses` trỏ về chúng; tổng `qtyChange` của các dòng `cancelled = false` bằng `stockQty` (−2); dòng bán đổi giá vốn về 0 và `costMissing: true`.
- [ ] **Step 2:** `pnpm test:int -- ledger`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết `ledger.ts`, `errors.ts`, `tx.ts`; sửa hook và `excel.ts`; xóa `adjustStock.ts`.
- [ ] **Step 4:** `pnpm test:int`. Kỳ vọng: PASS toàn bộ, kể cả `orders`, `hardening`, `hardening-2` (chốt đơn đồng thời, chốt hàng loạt không deadlock), `excel`, `dashboard`.
- [ ] **Step 5:** Commit "Sổ kho tính giá vốn: mọi thay đổi tồn qua recordMovements, đơn bán ghi giá vốn".

### Task 4: Ghi sổ, hủy, chép phiếu

**Files:**
- Create: `src/lib/inventory/vouchers.ts`, `src/endpoints/vouchers.ts`, `tests/helpers/inventory.ts`, `tests/unit/voucherTypes.spec.ts`, `tests/int/vouchers.int.spec.ts`
- Modify: `src/lib/inventory/voucherTypes.ts`, `src/collections/InventoryVouchers.ts` (gắn endpoints)

**Interfaces:**
- Consumes: `recordMovements`, `reverseVoucherMovements`, `assertOpen`, `inTransaction`, `InventoryError` (Task 3); `VOUCHER_TYPES` (Task 2).
- Produces trong `voucherTypes.ts` (thuần):
  - `vnDay(at: string | Date): string` (`YYYY-MM-DD` giờ VN).
  - `voucherCode(type: VoucherType, docDate: string, seq: number): string` → `NM-2612-0001` (năm 2 số, tháng của `docDate`, `seq` 4 số).
  - `occurredAtFor(type: VoucherType, docDate: string, now: Date): string` (`docDate` là `YYYY-MM-DD`; service chuyển giá trị ISO của field Payload bằng `vnDay` trước khi gọi): `docDate` = hôm nay VN → `now`; trước hôm nay → 00:00:00.000 giờ VN của ngày đó cho `direction: 'in'`, 23:59:59.999 giờ VN cho `out` và `set`; sau hôm nay → `InventoryError(400, 'Ngày chứng từ không được sau hôm nay')`.
  - `voucherProblems(v: { type: VoucherType; supplier?: unknown; order?: unknown; reason?: string | null; lines: { product: number; qty: number | null; unitCost?: number | null }[] }): string[]`: không có dòng; `qty` không nguyên hoặc ≤ 0 (DK, KK cho phép 0); thiếu `unitCost` hoặc âm ở DK, NM, TL; thiếu nhà cung cấp ở NM, TL; thiếu đơn ở KT; thiếu lý do ở XH; cùng sản phẩm ở hai dòng ("Sản phẩm lặp ở dòng 1, 3").
- Produces trong `vouchers.ts`:
  - `postVoucher(req: PayloadRequest, id: number): Promise<{ code: string }>`: trong `inTransaction`. Khóa dòng phiếu `FOR UPDATE`; `status ≠ draft` → `InventoryError(409, 'Phiếu đã ghi sổ')`; `voucherProblems`; với KT: số trả mỗi sản phẩm ≤ số đã bán ròng của đơn đó (tổng `-qtyChange` các dòng `sale`, `cancel_restore`, `customer_return` của đơn), sai thì "Số lượng trả vượt số đã bán ({n})"; gán mã: `pg_advisory_xact_lock(hashtext('voucher:' || prefix || yymm))` rồi số lớn nhất + 1; `recordMovements` (một dòng mỗi dòng phiếu, `voucher: id`, `order` với KT, `targetQty` với DK/KK, `qtyChange` âm với TL/XH); cập nhật phiếu `{ status: 'posted', code, postedAt, postedBy }` bằng `overrideAccess` và `context: { voucherService: true }`.
  - `cancelVoucher(req: PayloadRequest, id: number, reason: string): Promise<void>`: `reason` rỗng → `InventoryError(400, 'Cần lý do hủy phiếu')`; khóa phiếu; `status ≠ posted` → 409; `reverseVoucherMovements`; cập nhật `{ status: 'cancelled', cancelReason, cancelledAt, cancelledBy }` (cùng context).
  - Số dư của KT (số đã bán ròng) chỉ tính dòng `cancelled = false`.
  - `copyVoucher(req: PayloadRequest, id: number): Promise<{ id: number }>`: phiếu nháp mới cùng loại, đối tượng, hóa đơn, dòng; `docDate` = hôm nay.
- Endpoints trên `inventory-vouchers`: `POST /:id/post` → `{ code }`; `POST /:id/cancel` body `{ reason }` → `{ ok: true }`; `POST /:id/copy` → `{ id }`. Chưa đăng nhập → 401. `InventoryError` → `{ error: message }` với `status` của nó.
- `tests/helpers/inventory.ts`: `newProduct(payload, over?)`, `postPurchase(payload, user, lines: { product: number; qty: number; unitCost: number }[], docDate?)` trả phiếu đã ghi sổ. Task 6–9 dùng lại.

- [ ] **Step 1: Viết `tests/unit/voucherTypes.spec.ts`:** `voucherCode('purchase','2026-12-05',1)` → `'NM-2612-0001'`; `occurredAtFor('purchase','2026-12-17', new Date('2026-12-19T03:00:00Z'))` → `'2026-12-16T17:00:00.000Z'`; cùng ngày với `'write_off'` → `'2026-12-17T16:59:59.999Z'`; `docDate` = hôm nay VN → trả đúng `now`; `'2026-12-20'` khi now là `2026-12-19T03:00:00Z` → ném lỗi; `voucherProblems` cho từng lỗi nêu ở trên (một `it` mỗi lỗi, so chuỗi).
- [ ] **Step 2: Viết `tests/int/vouchers.int.spec.ts`** (gọi handler endpoint như `excel.int.spec.ts`):
  - NM 10 @ 100000 → mã khớp `/^NM-\d{4}-\d{4}$/`, sản phẩm `{ stockQty: 10, stockValue: 1000000 }`, 1 dòng sổ có `voucher`.
  - Ghi sổ lần hai → 409 "Phiếu đã ghi sổ"; `Promise.all` hai lần ghi một phiếu nháp → đúng một 200, một 409, sổ có 1 dòng.
  - Sửa dòng phiếu đã ghi sổ qua local API với `user` → lỗi; xóa phiếu đã ghi sổ → lỗi; xóa phiếu nháp → được.
  - Hủy không lý do → 400 "Cần lý do hủy phiếu"; hủy có lý do → dòng sổ của phiếu còn nguyên và mang `cancelled: true`, có thêm dòng đảo cùng số lượng ngược dấu, tồn và giá trị về như trước, `status: 'cancelled'`; hủy lần hai → 409; xóa phiếu đã hủy → lỗi.
  - Vòng hủy rồi chép: NM 10 @ 100000; chốt đơn 2; NM 10 @ 130000; hủy phiếu thứ hai, chép, ghi sổ bản chép → sản phẩm và `valueChange` của dòng bán bằng đúng số trước khi hủy; số dòng sổ của sản phẩm tăng thêm 2 (dòng đảo và dòng của bản chép), không giảm.
  - Lùi ngày qua kiểm kê: NM 10 lúc hôm nay −3; KK đếm 8 lúc hôm nay −1 (dòng KK `qtyChange: -2`); NM 5 lúc hôm nay −2 → dòng KK thành `qtyChange: -7`, `stockQty: 8`.
  - Khóa sổ: `lockedThrough` = hôm nay −2; ghi phiếu `docDate` hôm nay −3 → 400 chứa "đã khóa sổ"; hủy phiếu đã ghi ngày hôm nay −3 (ghi trước khi khóa) → 400. Cuối test đặt lại `null`.
  - `docDate` ngày mai → 400 "Ngày chứng từ không được sau hôm nay".
  - KT: đơn đã chốt 2 cái; trả 3 → 400 "Số lượng trả vượt số đã bán (2)"; trả 1 → giá trị cộng = giá vốn lúc bán của đơn.
  - XH thiếu lý do → 400.
- [ ] **Step 3:** `pnpm test:unit -- voucherTypes` và `pnpm test:int -- vouchers`. Kỳ vọng: FAIL.
- [ ] **Step 4:** Viết `voucherTypes.ts` (phần thuần), `vouchers.ts`, endpoints, helper test.
- [ ] **Step 5:** `pnpm test:unit`, `pnpm test:int`. Kỳ vọng: PASS.
- [ ] **Step 6:** Commit "Phiếu kho: ghi sổ, hủy, chép; mã phiếu theo tháng; chặn ngày khóa sổ".

### Task 5: Màn hình phiếu kho trong admin

**Files:**
- Create: `src/components/admin/VoucherActions.tsx`, `tests/e2e/kho.spec.ts`
- Modify: `src/collections/InventoryVouchers.ts` (field `ui` `actions` đầu form, `labels` tiếng Việt, cột danh sách `code, type, docDate, status, supplier, total`), `src/collections/Suppliers.ts` và `StockMovements.ts` (`labels`), `src/app/(payload)/admin/importMap.js` (`pnpm generate:importmap`)

**Interfaces:**
- Consumes: endpoints Task 4.
- Produces: `VoucherActions()` theo mẫu `OrderStatusAction.tsx` (`useDocumentInfo`, `useFormFields`, `fetch` với `credentials: 'include'`, `router.refresh()`, `<dialog>` xác nhận). Nháp: "Ghi sổ" (lỗi hiện `role="alert"`). Đã ghi sổ: "Hủy phiếu" (dialog có ô lý do bắt buộc), "In phiếu" (mở `/nhanh/in/phieu/{id}` tab mới), "Chép thành phiếu mới" (sau khi tạo thì chuyển tới `/admin/collections/inventory-vouchers/{id mới}`). Đã hủy: "In phiếu", "Chép thành phiếu mới", và dòng "Đã hủy: {lý do}". Phiếu nháp chưa lưu (chưa có `id`) không hiện gì.

- [ ] **Step 1: Viết `tests/e2e/kho.spec.ts`** (đăng nhập bằng `tests/helpers/login.ts`; sản phẩm tạo qua API trong `beforeAll`): tạo nhà cung cấp; tạo phiếu "Nhập mua" 1 dòng 3 × 1.000.000; Lưu; bấm "Ghi sổ" → thấy "Đã ghi sổ" và mã `NM-`; không còn nút Lưu; mở sản phẩm → "Giá vốn bình quân" 1.000.000, tồn 3, ô tồn không sửa được; quay lại phiếu, "Hủy phiếu" với lý do "Nhập nhầm" → "Đã hủy"; "Chép thành phiếu mới" → trang phiếu nháp mới có 1 dòng. Kiểm thêm ở 375px: các nút không tràn ngang (`scrollWidth <= clientWidth`).
- [ ] **Step 2:** `pnpm test:e2e:dev -- kho`. Kỳ vọng: FAIL.
- [ ] **Step 3:** Viết component, sửa collection, `pnpm generate:importmap`.
- [ ] **Step 4:** `pnpm test:e2e:dev -- kho`. Kỳ vọng: PASS.
- [ ] **Step 5:** Commit "Admin phiếu kho: nút ghi sổ, hủy, in, chép".

### Task 6: Excel: tồn chỉ để xem, file tồn đầu kỳ và kiểm kê

**Files:**
- Create: `src/lib/excel/voucherSheets.ts`, `tests/unit/voucherSheets.spec.ts`, `tests/int/voucherExcel.int.spec.ts`
- Modify: `src/endpoints/excel.ts`, `src/lib/excel/rowToProduct.ts`, `src/endpoints/vouchers.ts`, `src/app/(frontend)/nhanh/excel/page.tsx`, `src/app/(frontend)/nhanh/excel/ExcelPanel.tsx`, `tests/int/excel.int.spec.ts`, `tests/unit/excel.spec.ts`, `docs/deploy.md`
- Delete: `tests/helpers/excel.ts` (dấu bản xuất không còn dùng)

**Interfaces:**
- Consumes: collection phiếu (Task 2). Endpoint chỉ tạo phiếu nháp; test dùng `postVoucher` (Task 4) để ghi sổ.
- Excel sản phẩm: bỏ cột "Tồn lúc xuất" và sheet dấu bản xuất (`EXPORT_ID_SHEET`). Cột "Tồn" vẫn xuất để xem. Khi nhập: cột Tồn bị bỏ qua, mỗi dòng có Tồn khác tồn hiện tại thêm cảnh báo "Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê."; sản phẩm tạo mới luôn tồn 0. File cũ còn cột "Tồn lúc xuất" vẫn nhập được (cột lạ bị bỏ qua). Field `importRef` trên sổ kho giữ nguyên cho dữ liệu cũ.
- Produces trong `voucherSheets.ts`:
  - `openingTemplate(products: { sku: string; name: string; stockQty: number }[]): ExcelJS.Workbook`: cột `SKU`, `Tên`, `Số lượng` (điền sẵn tồn hiện tại), `Giá nhập (chưa VAT)` (trống).
  - `stocktakeTemplate(products: same): ExcelJS.Workbook`: cột `SKU`, `Tên`, `Tồn hệ thống`, `Số đếm` (trống).
  - `parseVoucherSheet(ws: ExcelJS.Worksheet, type: 'opening' | 'stocktake'): { lines: { sku: string; qty: number; unitCost?: number }[]; errors: { row: number; message: string }[] }`: ô số lượng hoặc số đếm trống → bỏ dòng; số âm, không nguyên, chữ → lỗi; `opening` thiếu hoặc âm giá nhập → lỗi; SKU trùng → lỗi ở mọi dòng trùng.
- Endpoints trên `inventory-vouchers`: `GET /template?type=opening|stocktake` (xlsx), `POST /import` (form `file`, `type`) → có lỗi (kể cả SKU không tồn tại) thì 400 `{ errors }` và không tạo gì; không lỗi thì tạo phiếu nháp DK hoặc KK, trả `{ id, lines: n }`. Giới hạn file và số dòng như `excel.ts` (5 MB, 3000 dòng).
- Trang `/nhanh/excel`: thêm 2 khối "Tồn đầu kỳ" và "Kiểm kê" (tải mẫu, tải lên, sau khi tạo thì hiện link "Mở phiếu nháp" tới admin). Sửa đoạn giải thích cột Tồn cho khớp quy tắc mới (bỏ toàn bộ đoạn về "Tồn lúc xuất").
- `docs/deploy.md`: thêm mục "Chuyển sang kho có giá vốn": migrate → nhập sản phẩm → tải mẫu tồn đầu kỳ → điền số lượng và giá nhập từ file Excel của kế toán → tải lên → kiểm phiếu DK nháp → Ghi sổ → mở báo cáo nhập–xuất–tồn, không còn cảnh báo "chưa có giá vốn".

- [ ] **Step 1: Viết `tests/unit/voucherSheets.spec.ts`:** dựng workbook trong bộ nhớ: dòng hợp lệ ra `lines` đúng; ô trống bị bỏ; `-1`, `1.5`, `"mười"` ra lỗi có số dòng; SKU trùng ở dòng 2 và 4 → 2 lỗi; `opening` thiếu giá → lỗi.
- [ ] **Step 2: Sửa và thêm int test:** `excel.int.spec.ts` bỏ các test cộng trừ tồn theo "Tồn lúc xuất", thay bằng: nhập file có Tồn khác → tồn không đổi, có cảnh báo; tạo mới với Tồn 3 → tồn 0. `voucherExcel.int.spec.ts`: tải mẫu kiểm kê có đúng 4 cột và tồn hệ thống; tải lên với 2 dòng có số đếm, 1 dòng trống → phiếu KK nháp 2 dòng; ghi sổ (qua `postVoucher`) → tồn = số đếm; file có SKU lạ → 400, không có phiếu mới; mẫu tồn đầu kỳ tải lên → phiếu DK nháp có `unitCost`.
- [ ] **Step 3:** `pnpm test:unit -- voucherSheets excel` và `pnpm test:int -- excel voucherExcel`. Kỳ vọng: FAIL.
- [ ] **Step 4:** Viết code, sửa trang, sửa `deploy.md`, xóa helper.
- [ ] **Step 5:** `pnpm test:unit`, `pnpm test:int`. Kỳ vọng: PASS.
- [ ] **Step 6:** Commit "Excel: tồn chỉ để xem; mẫu tồn đầu kỳ và kiểm kê tạo phiếu nháp".

### Task 7: In phiếu và phiếu xuất kho của đơn

**Files:**
- Create: `src/lib/inventory/printData.ts`, `src/components/staff/PrintSheet.tsx`, `src/components/staff/PrintSheet.module.css`, `src/app/(frontend)/nhanh/in/phieu/[id]/page.tsx`, `src/app/(frontend)/nhanh/in/don/[code]/page.tsx`, `tests/unit/printData.spec.ts`, `tests/e2e/in-phieu.spec.ts`
- Modify: `src/lib/domain/money.ts` (thêm `soTienBangChu`)
- Test: `tests/unit/money.spec.ts` (mới)

**Interfaces:**
- Produces:
  - `soTienBangChu(n: number): string`: số nguyên ≥ 0. Nhóm 3 chữ số đơn vị, nghìn, triệu, tỷ; nhóm toàn 0 bỏ qua; nhóm không đứng đầu có hàng trăm 0 thì đọc "không trăm"; hàng chục 0 và đơn vị khác 0 đọc "linh"; chục 1 đọc "mười"; đơn vị 5 sau chục ≥ 1 đọc "lăm"; đơn vị 1 sau chục ≥ 2 đọc "mốt"; đơn vị 4 đọc "bốn". Viết hoa chữ đầu, thêm " đồng".
  - `type PrintDoc = { title: string; code: string; date: string; status: 'draft' | 'posted' | 'cancelled'; company: { legalName: string; taxCode: string; address: string }; party: { label: string; name: string; address: string | null } | null; reference: string | null; description: string; columns: 'value' | 'count'; lines: { sku: string; name: string; unit: 'Cái'; qty: number; unitPrice: number; amount: number; systemQty?: number; diff?: number }[]; total: number; totalInWords: string; signers: string[] }`
  - `printMeta(kind: VoucherType | 'order'): { title: string; signers: string[]; columns: 'value' | 'count' }` (thuần, chứa toàn bộ bảng tiêu đề và người ký dưới đây).
  - `voucherPrint(payload: Payload, id: number): Promise<PrintDoc | null>` và `orderPrint(payload: Payload, code: string): Promise<PrintDoc | null>`. Tiêu đề: DK, NM, KT → "PHIẾU NHẬP KHO"; TL, XH, đơn hàng → "PHIẾU XUẤT KHO"; KK → "BIÊN BẢN KIỂM KÊ" (`columns: 'count'`, `systemQty = qtyAfter − qtyChange` của dòng sổ, `diff = qtyChange`). Đơn giá trên phiếu xuất của đơn là giá vốn (từ dòng `sale` của đơn); NM là đơn giá chưa VAT. Người ký: phiếu nhập "Người lập phiếu", "Người giao hàng", "Thủ kho", "Kế toán trưởng"; phiếu xuất "Người lập phiếu", "Người nhận hàng", "Thủ kho", "Kế toán trưởng"; kiểm kê "Người kiểm kê", "Thủ kho", "Kế toán trưởng", "Giám đốc". Mỗi ô ký có dòng "(Ký, họ tên)".
  - Đủ 7 nội dung của Luật Kế toán Điều 16.1 (nghiên cứu A3): `party` là nhà cung cấp (tên, địa chỉ) với NM/TL, khách (tên, địa chỉ của đơn) với KT và đơn hàng, `null` với DK/XH/KK. `reference`: "Theo hóa đơn {ký hiệu} số {số} ngày {dd/mm/yyyy}" với NM/TL, "Theo đơn {mã}" với KT, "Phiếu nhập gốc {mã}" với TL có phiếu gốc. `description` (lý do nhập/xuất): NM "Nhập mua hàng", TL "Trả lại hàng mua", KT "Nhập lại hàng khách trả", XH = `reason` của phiếu, DK "Tồn đầu kỳ", KK "Kiểm kê kho", đơn "Xuất bán theo đơn {mã}"; có `reason` hay ghi chú thì nối thêm sau dấu ": ". Biên bản kiểm kê in thêm giờ ghi sổ và khung trống "Ý kiến xử lý chênh lệch" (mẫu 05-VT).
  - `PrintSheet({ doc }: { doc: PrintDoc })`: A4 dọc (`@page { size: A4; margin: 12mm }`), ẩn thanh điều hướng `/nhanh` khi in, nút "In" (`window.print()`) chỉ hiện trên màn hình. Phiếu nháp có chữ chìm "NHÁP", phiếu hủy có "ĐÃ HỦY".
- Trang: xác thực như `nhanh/excel/page.tsx` (`payload.auth`, chưa đăng nhập thì `redirect('/admin/login')`), `robots: noindex`, không tìm thấy thì `notFound()`.

- [ ] **Step 1: Unit test** (`tests/unit/money.spec.ts`)**:** `soTienBangChu`: `0` → "Không đồng"; `15` → "Mười lăm đồng"; `21` → "Hai mươi mốt đồng"; `24` → "Hai mươi bốn đồng"; `105` → "Một trăm linh năm đồng"; `1250000` → "Một triệu hai trăm năm mươi nghìn đồng"; `1000005` → "Một triệu không trăm linh năm đồng"; `2000000000` → "Hai tỷ đồng". `printData.spec.ts`: hàm chọn tiêu đề và người ký theo loại phiếu (tách thành hàm thuần `printMeta(type | 'order')`).
- [ ] **Step 2: e2e `in-phieu.spec.ts`:** chưa đăng nhập mở `/nhanh/in/phieu/1` → về `/admin/login`; đăng nhập, phiếu NM đã ghi sổ (tạo qua API, nhà cung cấp có địa chỉ, có số hóa đơn) → thấy "PHIẾU NHẬP KHO", mã phiếu, tên công ty, tên và địa chỉ nhà cung cấp, "Theo hóa đơn", tên sản phẩm, tổng tiền bằng số và bằng chữ, "Nhập mua hàng", chữ "Thủ kho"; đơn đã chốt → `/nhanh/in/don/{code}` thấy "PHIẾU XUẤT KHO" và mã đơn.
- [ ] **Step 3:** Chạy các test trên. Kỳ vọng: FAIL.
- [ ] **Step 4:** Viết code.
- [ ] **Step 5:** `pnpm test:unit`, `pnpm test:e2e:dev -- in-phieu`. Kỳ vọng: PASS.
- [ ] **Step 6:** Commit "In phiếu nhập, xuất, kiểm kê và phiếu xuất kho của đơn".

### Task 8: Báo cáo nhập–xuất–tồn và thẻ kho

**Files:**
- Create: `src/lib/inventory/reports.ts`, `src/lib/inventory/reportData.ts`, `src/lib/excel/reportSheets.ts`, `src/endpoints/reports.ts`, `src/app/(frontend)/nhanh/bao-cao/page.tsx`, `src/app/(frontend)/nhanh/bao-cao/ReportFilters.tsx`, `tests/unit/inventoryReports.spec.ts`, `tests/int/inventoryReports.int.spec.ts`
- Modify: `src/collections/StockMovements.ts` (gắn endpoint), `src/app/(frontend)/nhanh/layout.tsx` (link "Báo cáo")

**Interfaces:**
- Produces trong `reports.ts` (thuần):
  - `type LedgerRow = { productId: number; sku: string; name: string; category: string | null; occurredAt: string; kind: MovementKind; qtyChange: number; valueChange: number; cogsAdjust: number; qtyAfter: number; valueAfter: number; unitCost: number; docCode: string; note: string | null; orderId: number | null }`
  - `type Opening = Map<number, { qty: number; value: number }>`
  - `stockSummary(opening: Opening, rows: LedgerRow[], products: { id: number; sku: string; name: string }[]): StockSummaryRow[]` với `StockSummaryRow = { productId; sku; name; openQty; openValue; inQty; inValue; outQty; outValue; closeQty; closeValue }`. `qtyChange > 0` → nhập (số lượng, `valueChange`); `< 0` → xuất (`-qtyChange`, `-valueChange`); `qtyChange = 0` mà `valueChange ≠ 0` (đầu kỳ đặt lại giá) → cột nhập nếu dương, xuất nếu âm, số lượng 0; `cogsAdjust ≠ 0` → cộng `-cogsAdjust` vào giá trị xuất. Mọi sản phẩm có tồn đầu hoặc có dòng trong kỳ đều có hàng, kể cả hàng toàn 0 thì bỏ.
  - `stockCard(open: { qty: number; value: number }, rows: LedgerRow[]): StockCardLine[]` với `StockCardLine = { date: string; docCode: string; description: string; inQty: number; outQty: number; unitCost: number; inValue: number; outValue: number; balanceQty: number; balanceValue: number }`. Dòng có `cogsAdjust ≠ 0` tách thêm một dòng "Điều chỉnh giá vốn tồn âm".
  - `missingCost(rows: StockSummaryRow[], costMissingIds: Set<number>): string[]` (SKU còn thiếu giá vốn, để hiện cảnh báo).
- Mọi truy vấn báo cáo chỉ đọc dòng `cancelled = false`. Phiếu đã hủy vẫn xem được trong danh sách phiếu.
- Produces trong `reportData.ts`: `loadLedger(payload: Payload, q: { from: string; to: string; productId?: number }): Promise<{ opening: Opening; rows: LedgerRow[]; products: { id: number; sku: string; name: string }[]; costMissingIds: Set<number> }>`. `from`, `to` là ngày VN, tính từ 00:00 `from` đến hết `to`. Tồn đầu: `DISTINCT ON (product_id)` dòng cuối trước `from` theo `(occurred_at, id)`. `docCode` = mã phiếu, hoặc mã đơn, hoặc "Đối chiếu" với dòng cũ không có cả hai.
- Endpoint trên `stock-movements`: `GET /reports/:name` với `name` ∈ `nhap-xuat-ton`, `the-kho` (cần `product`); query `from`, `to` (mặc định tháng hiện tại giờ VN). Chưa đăng nhập → 401. Trả xlsx, tên file `nhap-xuat-ton_{from}_{to}.xlsx`, `the-kho_{sku}_{from}_{to}.xlsx`. Sheet: dòng 1 tên công ty, dòng 2 tên báo cáo và kỳ, dòng 4 tiêu đề cột, số tiền định dạng `#,##0`, có dòng tổng.
- Trang `/nhanh/bao-cao?tab=nxt|the-kho|lai-gop|mua-vao&from=&to=&product=&group=`: bảng trên màn hình, nút "Tải Excel" trỏ endpoint, dòng cảnh báo "Còn {n} sản phẩm chưa có giá vốn đầu kỳ: …" khi `missingCost` không rỗng. Bảng cuộn ngang trong khung riêng trên điện thoại. Tab `lai-gop`, `mua-vao` làm ở Task 9.

- [ ] **Step 1: Unit test:** `stockSummary` với dữ liệu tay: tồn đầu 10 / 1.000.000; nhập 5 / 650.000; xuất 3 / 330.000; xuất 1 / 110.000 → `{ openQty: 10, inQty: 5, inValue: 650000, outQty: 4, outValue: 440000, closeQty: 11, closeValue: 1210000 }`; bất biến đầu + nhập − xuất = cuối cho cả số lượng và giá trị; dòng `cogsAdjust: -400000` cộng 400.000 vào giá trị xuất. `stockCard` cho số dư chạy đúng từng dòng và tách dòng điều chỉnh.
- [ ] **Step 2: Int test** (dùng `tests/helpers/inventory.ts`): NM 10 @ 100000 ngày hôm nay −10; NM 5 @ 130000 hôm nay; chốt đơn 3; XH 1 → báo cáo từ hôm nay −5 đến hôm nay của sản phẩm ra đúng các số ở Step 1. Gọi endpoint `nhap-xuat-ton` → 200, `Content-Type` xlsx, đọc lại bằng exceljs thấy dòng 4 là tiêu đề và có dòng SKU đó; chưa đăng nhập → 401.
- [ ] **Step 3:** Chạy test. Kỳ vọng: FAIL.
- [ ] **Step 4:** Viết code và trang.
- [ ] **Step 5:** `pnpm test:unit`, `pnpm test:int`. Kỳ vọng: PASS.
- [ ] **Step 6:** Commit "Báo cáo nhập–xuất–tồn và thẻ kho, xem và tải Excel".

### Task 9: Lãi gộp, bảng kê hóa đơn mua vào, dashboard

**Files:**
- Modify: `src/lib/inventory/vat.ts`, `src/lib/inventory/reports.ts`, `src/lib/inventory/reportData.ts`, `src/lib/excel/reportSheets.ts`, `src/endpoints/reports.ts`, `src/app/(frontend)/nhanh/bao-cao/page.tsx`, `src/lib/admin/dashboard.ts`, `src/components/admin/DashboardBlocks.tsx`, `tests/unit/vat.spec.ts`, `tests/unit/inventoryReports.spec.ts`, `tests/int/inventoryReports.int.spec.ts`, `tests/int/dashboard.int.spec.ts`

**Interfaces:**
- Produces:
  - `exVat(gross: number, rate: number): number` trong `vat.ts` = `roundVnd(gross × 100 / (100 + rate))`. Phần 3 phải dùng đúng cách làm tròn này khi lập hóa đơn (nghiên cứu A, hệ quả "Thuế suất VAT trên dòng đơn").
  - `type SaleLine = { occurredAt: string; productId: number; productName: string; category: string | null; kind: 'sale' | 'cancel_restore' | 'customer_return' | 'cogs_adjust'; qty: number; revenue: number; cogs: number }` (doanh thu chưa VAT có dấu: bán dương, hoàn và trả âm; giá vốn có dấu tương ứng; `cogs_adjust` có `revenue: 0`, `cogs: -cogsAdjust`).
  - `grossProfit(lines: SaleLine[], extra: { writeOff: number; stocktakeDiff: number }, group: 'day' | 'month' | 'product' | 'category'): { rows: ProfitRow[]; total: ProfitRow; writeOff: number; stocktakeDiff: number; afterLosses: number }` với `ProfitRow = { key: string; label: string; revenue: number; cogs: number; profit: number; margin: number | null }` (`margin = profit / revenue`, doanh thu 0 thì `null`). `afterLosses = total.profit − writeOff − stocktakeDiff` (thiếu kiểm kê là số dương).
  - `loadSaleLines(payload, { from, to })`: dòng sổ `sale`, `cancel_restore`, `customer_return` trong kỳ nối dòng đơn; đơn giá = bình quân theo số lượng các dòng đơn của sản phẩm đó trong đơn; doanh thu = `exVat(đơn giá × số lượng, vatRate của dòng đơn)`; giá vốn = `-valueChange`; cộng các dòng có `cogsAdjust ≠ 0` thành `cogs_adjust`.
  - `purchaseInvoices(payload, { from, to })`: phiếu NM, TL trạng thái `posted` (không lấy `cancelled`) có `docDate` trong kỳ; mỗi phiếu × thuế suất một hàng `{ docCode, invoiceSymbol, invoiceNo, invoiceDate, supplier, taxCode, amount, vatRate, vatAmount }`, TL mang số âm.
  - Endpoint thêm `lai-gop` (query `group`) và `bang-ke-mua-vao`.
  - `DashboardData` thêm `inventoryValue: number` (tổng `stockValue`) và `grossProfitMonth: number` (lãi gộp từ đầu tháng VN). `DashboardBlocks` thêm 2 ô "Giá trị tồn kho", "Lãi gộp tháng này".

- [ ] **Step 1: Unit test** (`exVat` trong `vat.spec.ts`)**:** `exVat(11000000, 10)` → 10000000; `exVat(999, 10)` → 908; `exVat(1000000, 8)` → 925926; `exVat(500000, 0)` → 500000. `grossProfit` nhóm theo `day` gộp hai dòng cùng ngày, theo `category` gộp hai sản phẩm cùng danh mục; dòng `cogs_adjust` làm giảm lãi; `margin` null khi doanh thu 0.
- [ ] **Step 2: Int test:** sản phẩm giá 11.000.000, `vatRate` 10; NM 3 @ 8000000; chốt đơn 2 → lãi gộp tháng `{ revenue: 20000000, cogs: 16000000, profit: 4000000, margin: 0.2 }`; KT trả 1 → `{ revenue: 10000000, cogs: 8000000 }`. NM 2 dòng (2 × 1.000.000 thuế 10; 1 × 500.000 thuế 8, hóa đơn `AA/26E` số `123`) → bảng kê 2 hàng `{ amount: 2000000, vatAmount: 200000 }`, `{ amount: 500000, vatAmount: 40000 }`. `dashboard.int.spec.ts`: thêm kiểm `inventoryValue` tăng đúng giá trị phiếu nhập vừa ghi.
- [ ] **Step 3:** Chạy test. Kỳ vọng: FAIL.
- [ ] **Step 4:** Viết code, thêm 2 tab vào trang báo cáo, 2 ô dashboard.
- [ ] **Step 5: Kiểm toàn bộ:** `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit`, `pnpm test:int`, `pnpm check:migrations`, `pnpm test:e2e` (bản build, gồm perf). Kỳ vọng: tất cả PASS; perf trang chủ vẫn dưới ngưỡng (ngưỡng hay dao động 2.2–2.9 giây khi chạy lạnh: nếu FAIL thì chạy lại một lần trước khi kết luận).
- [ ] **Step 6:** Commit "Lãi gộp, bảng kê hóa đơn mua vào, giá trị tồn trên dashboard".
