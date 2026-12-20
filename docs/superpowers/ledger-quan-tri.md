# Sổ theo dõi đợt "giao diện quản trị" (nhánh `quan-tri`)

Kế hoạch: `docs/superpowers/plans/2026-12-20-quan-tri-kho-giao-dien.md`. Tiến độ từng task: mục 11 của kế hoạch. File này ghi những gì còn để sau khi xong T16, kèm lý do, và các vấn đề có từ trước mà đợt này đã đo.

## Đã xử lý ở T16 (từ các lần rà soát T1–T15)

- e2e đăng nhập đua nhau: mỗi worker Playwright một tài khoản quản trị (`tests/e2e/admin.ts`, `e2e-admin-<n>@test.local`, tạo trong `scripts/e2e-prepare.ts`). Nguyên nhân: `payload/dist/auth/sessions.js` `addSessionToUser` đọc rồi ghi lại cả danh sách phiên, hai lần đăng nhập cùng lúc một tài khoản ghi đè phiên của nhau.
- Lớp chặn tham số URL chung: `staffCtx` bỏ ký tự điều khiển ở mọi tham số (`src/lib/staff/params.ts`), `isRealDay` không nhận năm trước 1900 (cả `parsePeriod` của báo cáo). e2e mở mọi màn hình với tham số bẩn.
- Menu trái: huy hiệu là một phần tên liên kết (hết lỗi axe `label-content-name-mismatch`), axe chạy trên cả menu; ô đánh dấu có lại viền tiêu điểm `--c-info`; lưới khung trang chuyển từ `<style>` trong StaffNav sang `custom.scss`.
- Báo cáo: nút "Tải Excel" (cần đếm sản phẩm ở tab Thẻ kho) nằm dưới Suspense riêng; mọi view theo mẫu `staffCtx` trước, dữ liệu trong con async dưới `<Suspense>` (Excel không đọc dữ liệu ở server).
- Gộp trùng: `daysLeft`, "bán 30 ngày" (lý do, mốc) của Tổng quan dùng chung với Tồn kho; nhãn lý do của dòng sổ trong phiếu dùng `LEDGER_REASONS`; `idOf/numOrNull/strOrNull/isoOf` ở `src/lib/staff/rows.ts`, `first/cleanText` ở `params.ts`, `dmy` ở `period.ts`.
- Xóa Tổng quan cũ (`DashboardBlocks`, `lib/admin/dashboard.ts`), nút phiếu cũ (`VoucherActions`, trường `actions`); test cũ chuyển sang `loadOverview`/`loadTodo`/`resolveRange`.
- e2e: bỏ `filter({ visible: true })` che lỗi lặp nội dung, thay bằng đợi còn đúng một bản (`tests/e2e/settled.ts`).
- Gạch dưới khi rê chuột ở đường dẫn đầu trang chỉ bật khi có chuột (`hover: hover`).
- e2e phiếu 1.100 dòng dọn phiếu và 1.100 sản phẩm nháp của nó (trước đây để lại, CSDL kiểm thử phình lên ~1.500 sản phẩm và `excel.int.spec.ts` "Liên hệ báo giá" chạy 57–60 giây, quá giờ 60 giây khi `verify:code` chạy int ngay sau một lần e2e).
- `productStock.ts` dùng chung mốc và lý do "bán 30 ngày" với Tồn kho.

## Kiểm toàn bộ ở T16 (21/12/2026)

- `pnpm verify:code` trên nhánh `quan-tri`: unit 535/535, int 231/231, `check:migrations` OK, e2e bản production 188 qua, 1 bỏ qua (trạng thái trống của Phiếu kho chỉ kiểm được khi CSDL chưa có phiếu), 0 lỗi, **2 worker mặc định**.
- Hiệu năng trang khách (perf, 4G, CPU ×4): trang chủ LCP 1.308 ms, CLS 0; trang sản phẩm LCP 1.064 ms, CLS 0,0001. Mốc trước đợt này (`ledger-kho-gia-von.md`, adfeae9): 1.756 ms và 1.484 ms. Trang khách không chậm đi.
- axe (serious/critical) trên 8 màn hình (Tổng quan, Phiếu kho, Soạn phiếu NM, Tồn kho, Sổ kho, Báo cáo, Excel, Tạo đơn): 0. Ở 390px 11 màn hình không cuộn ngang. Ảnh: `docs/mock/quan-tri/shots/final-*.png` (1440 và 390).
- "Giảm chuyển động": chỉ còn huy hiệu menu mờ dần 150ms (H9, chỉ opacity, đúng mục 4.5). Không còn `transition: all` trong `src/components/staff`.

## Để sau (mỗi dòng một lý do)

### Chủ cần xem
- T1: lựa chọn "Build PC" ở Yêu cầu tư vấn đổi thành "Lắp máy bộ" trong quản trị, trang khách vẫn ghi "Build PC": chủ chọn một tên.
- T13: số tồn hiện hai lần ở form sản phẩm (ô Tồn kho của Payload và khối "Tồn kho"): giữ theo quyết định của chủ, chờ chủ xem.

### Giao diện, truy cập
- T2: vài chuyển màu nền/viền ngoài danh sách được phép ở mục 4.5 (đều ≤ 150ms, chỉ màu): không lệch cảm giác, sửa cùng lần soát hiệu ứng sau.
- T2: BarChart mỗi cột một điểm dừng Tab (nên roving tabindex): biểu đồ luôn có bảng "Xem dạng bảng" thay thế; làm khi có thời gian.
- T2: vùng bấm nhỏ ở liên kết sắp xếp, đường dẫn đầu trang, `<summary>` khi dùng chuột (≥ 32px chưa đạt ở vài chỗ): cảm ứng đã 44px; cần đo lại từng chỗ.
- T2: CSS ẩn chữ cho trình đọc màn hình lặp ở 5 module; VoucherStatus tự vẽ lại StatusBadge: gộp khi đổi thiết kế thành phần, không đổi hành vi.
- T2: Combobox chưa đọc số kết quả, `aria-controls` trỏ id không có khi đóng: trình đọc màn hình vẫn đọc lựa chọn; sửa cùng lần soát ARIA.
- T2/T5: chưa có kiểu popover H6 dùng chung (menu Tạo phiếu tự viết): chỉ có hai chỗ dùng.
- T5: menu "Tạo phiếu" mở bằng chuột rồi dùng phím còn vài chỗ hụt; nhiều liên kết cùng tên "(chưa có số)"; thanh lọc cao ở 390px; vài giá trị CSS lệch thang 4/8: nhỏ, gom vào lần chỉnh giao diện kế tiếp.
- T7: KK chưa có phím mũi tên giữa các tab; axe chưa chạy trên hộp thoại; phiếu KK đã ghi sổ chỉ hiện Thực đếm (đúng thiết kế): cần lần soát truy cập riêng cho trình soạn.
- T7: cảnh báo rời trang không bắt nút Back / `router.push`: Next chưa có API chặn điều hướng phía client; cần cách riêng.
- T13: canh phải ô tiền nhưng tiêu đề cột danh sách Payload canh trái; giá trị CSS lệch thang; CSS ô dùng chéo thư mục; ô tùy chỉnh mất liên kết hàng nếu đổi thứ tự cột: phụ thuộc cách Payload dựng bảng.
- T14: thanh chỉ mục đang chọn (box-shadow) mất trong chế độ tương phản cao của Windows; tìm theo điện thoại khớp mọi cụm 2+ ký tự; bộ nhớ danh mục sản phẩm không xóa khi đổi người dùng (mọi người cùng quyền): nhỏ.
- T4: tên hàng ở "Cần nhập hàng" bị cắt ở 390px (có `title` đầy đủ): chấp nhận được.

### Dữ liệu, server
- T4: `overview.ts` ~420 dòng (phần "Vừa xảy ra" nên tách file): tách khi sửa lần sau.
- T4: ô "mã hàng" đếm mọi sản phẩm, kể cả nháp: chủ xác nhận cách đếm.
- T4: liên kết Zalo "đơn chưa báo được" dùng `where[and]` chưa kiểm trên bộ lọc giao diện Payload: liên kết mở được danh sách, chỉ chưa chắc bộ lọc hiện đúng.
- T6: xem trước ghi sổ phiếu KT chưa kiểm như `/post` (đơn hoàn thành, số trả ≤ số bán, ngày ≥ ngày bán): `/post` vẫn chặn và trình soạn hiện lỗi của server.
- T6: dòng có sản phẩm đã mất bị bỏ im lặng trong `loadVoucherDoc`/xem trước: DB cấm xóa sản phẩm có dòng phiếu, chỉ dữ liệu cũ mới gặp.
- T6: chưa có test cho giá trị TL / `fillReturnCosts`, DK trên mã đang có tồn, "sau hôm nay", thứ tự `lastCost` khi chèn lùi ngày: logic dùng lại của `vouchers.ts` đã có test riêng.
- T6/T8: chưa đo thời gian `products-index` và `scopeOf` với 1.100 mã: đo cùng lần thử phiếu tồn đầu kỳ cỡ thật trên staging (docs/deploy.md).
- T7: `canSave` lặp lại kiểm tra của server (không bao giờ tới được); vài `setState` không theo dạng hàm; SKU trùng cuộn tới dòng nhưng chưa chuyển tiêu điểm; "SKU-001" ở dòng đầu bị hiểu là tiêu đề: nhỏ, không sai số.
- T7: VoucherEditor/HeaderFields và CSS 1.000 dòng nên tách: tách khi sửa lần sau.
- T7: kho.spec chưa kiểm cách hiện lỗi `/post` của server: xem trước đã chặn trường hợp thường gặp.
- T8: CTE `mv` chạy hai lần mỗi lần mở Tồn kho; chưa test hết các cách sắp xếp và lọc danh mục: đủ nhanh ở cỡ hiện tại.
- T9: tải Excel sổ kho đếm hai lần; số dòng tiêu đề viết cứng (> 4); chưa có ca int ở ranh giới ngày VN; mẹo `:not(#_)` tăng độ ưu tiên CSS: nhỏ.
- T10: tổng ở ô tổng và hàng tổng tính hai lần; Button chưa có biến thể tải file (Excel dùng `.dl` riêng): gộp khi thêm biến thể.
- T11: chữ xem trước có thể ghi "Dự kiến" (dryRun bỏ qua validator của Payload); `status === 200` thay vì `res.ok` (endpoint luôn trả 200); hai vùng `aria-live`; e2e để lại sản phẩm tạo mới: nhỏ.
- T12: chưa có ảnh trạng thái trống của Tạo đơn nhanh.
- T4: test int "cần nhập hàng" dựa vào mã bán 500 chiếc nằm trong 8 dòng đầu của CSDL dùng chung: rủi ro thấp.
- T5: e2e trạng thái trống bỏ qua khi spec khác đã tạo phiếu; int `party` chỉ có NM/XH; chưa test phiếu có giá mà tổng null: trạng thái trống có ảnh chụp T5.

## Có từ trước, đã đo ở T16

- **Log "new Date() while prerendering" ở mọi trang /admin** (khoảng 200 dòng mỗi lần chạy e2e đủ): mỗi yêu cầu /admin (cả trang đăng nhập và form Payload gốc) in một lỗi. Ngăn xếp chỉ vào `jose` `jwtVerify` trong chiến lược JWT của Payload (`authenticate`), chạy trong `RootPage`/`RootLayout` của Payload trước mọi view của ta, nên `connection()` trong `staffCtx` (đã có, đứng ngay sau bước chặn đăng nhập) không chặn được. Đã thử thêm `await connection()` vào `src/app/(payload)/admin/[[...segments]]/page.tsx` và `layout.tsx` (Payload sinh): `next build` dừng với lỗi "connection() accessed outside of <Suspense>… blocking the page load" (blocking-prerender-dynamic). Muốn qua phải bọc `RootPage` trong `<Suspense>` (như trang in) hoặc đặt `instant = false`, tức là đổi cách Payload dựng và chuyển hướng trang quản trị: không làm, đã bỏ thử nghiệm. Không ảnh hưởng hành vi (trang vẫn 200, chỉ là log).
- **hardening.spec.ts "sản phẩm vừa đăng trả 200 ngay"** thỉnh thoảng 404 khi chạy cả bộ song song: `src/hooks/revalidate.ts` xóa cache tag `products` trong `after()` (sau khi phản hồi đã gửi, để transaction đã commit), nên yêu cầu kế tiếp có thể tới trước khi callback chạy và proxy đọc danh sách đường dẫn cũ. Code giống hệt `main` (`git diff main -- web/src/hooks/revalidate.ts web/src/proxy.ts` rỗng). Không do thứ tự test: lần chạy đủ trên mã gốc T15 với một tài khoản mỗi worker qua 1/1. Test nay chờ tối đa 5 giây; sửa thật nằm ở hook (ngoài phạm vi đợt này, `src/hooks/*` cấm sửa).
- **Xuất Excel sản phẩm chậm**: `GET /api/products/export` mất khoảng 14 giây với 1.480 sản phẩm trên máy dev (đo trong `excel.int.spec.ts`). Không đổi ở đợt này; đo lại trên staging cùng lần thử phiếu tồn đầu kỳ cỡ thật.
