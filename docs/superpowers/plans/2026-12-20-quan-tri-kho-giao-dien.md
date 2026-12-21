# Thiết kế lại trang quản trị, kho và báo cáo: nghiên cứu, thiết kế, API, kế hoạch làm

> **Cho agent thực hiện:** BẮT BUỘC dùng skill `superpowers:subagent-driven-development` (khuyên dùng) hoặc `superpowers:executing-plans` để làm từng task. Mỗi bước có ô `- [ ]` để đánh dấu. Trước khi viết giao diện, nạp skill `emil-design-eng` và `frontend-design:frontend-design`; trước khi vẽ biểu đồ, nạp skill `dataviz`.

**Mục tiêu:** Biến trang quản trị (Payload mặc định, nền tối, tiếng Anh) thành một nơi làm việc sáng màu, tiếng Việt, dễ dùng cho 1–3 người: nhìn là biết hôm nay cần làm gì, lập phiếu kho nhanh, xem tồn và lãi gộp không cần mở Excel.

**Kiến trúc:** Giữ Payload admin làm một vỏ duy nhất (một lần đăng nhập, một menu trái). Vỏ được đổi màu, đổi chữ, đổi menu. Các màn hình nghiệp vụ (Tổng quan, Phiếu kho, Tồn kho, Sổ kho, Báo cáo, Excel, Tạo đơn nhanh) là custom view của Payload, đọc dữ liệu bằng hàm phía server; chỗ nào trình duyệt cần gọi thì có endpoint JSON dưới `/api/staff/*`. Nghiệp vụ kho (giá vốn, ghi sổ, hủy phiếu) không đổi.

**Công nghệ:** Next.js 16.4.6 (App Router, `cacheComponents`), Payload 3.96.0, React 19.2, Postgres, CSS Modules + token trong `src/styles`, `@phosphor-icons/react`, `fuse.js`, `exceljs`, Vitest, Playwright, `@axe-core/playwright`. Không thêm thư viện giao diện hay thư viện biểu đồ.

**Spec nghiệp vụ gốc (đọc kèm):** `docs/superpowers/specs/2026-12-19-kho-ke-toan-design.md`, `docs/spec.md`, `docs/redesign-plan.md` (bảng màu "Cam sáng", chỉ nền sáng).

---

## 0. Cách dùng file này

- File này là nguồn duy nhất cho đợt "giao diện quản trị". Mục 1–2 là căn cứ, mục 3–5 là quyết định thiết kế và hợp đồng API, mục 6–7 là ràng buộc chung, mục 8 là các task, mục 9 là cách chia cho sub agent, mục 10 là câu hỏi chờ chủ.
- Mỗi sub agent đọc: mục 0, 3, 4.1–4.6, 5.4, 6, 7 và **đúng một task** ở mục 8 (kèm mục 4.7 của màn hình đó và phần API nó dùng ở mục 5). Không sửa file ngoài danh sách "Files" của task.
- Code nền là nhánh `kho-gia-von` (worktree `P:\ba-kho`, chưa gộp vào `main`). Mọi đường dẫn code trong file này tính từ `web/`.
- File này đang nằm ở `p:\ba\docs\superpowers\plans\` trên `main`, chưa commit. Task T0 chép nó vào nhánh làm việc.
- Chữ trên giao diện: tiếng Việt, viết hoa chữ đầu câu. Tên biến, tên hàm, tên file: tiếng Anh như code hiện có.

---

## 1. Hiện trạng (kiểm trong code và trình duyệt ngày 20/12/2026)

| Chỗ | Đang thế nào | Căn cứ |
|---|---|---|
| Vỏ quản trị | Giao diện Payload mặc định. Nền tối theo máy, chữ tiếng Anh ("Email", "Password", "Login"), logo Payload. Trái với quyết định "chỉ nền sáng" của chủ. | `src/app/(payload)/custom.scss` rỗng; `src/payload.config.ts` không có `admin.theme`, `i18n`, `graphics` |
| Menu trái | Chỉ nhóm "Kho" có tên nhóm (Phiếu kho, Sổ kho, Nhà cung cấp). 11 collection còn lại nằm chung một nhóm, tên là slug tiếng Anh. Báo cáo, Excel, Tạo đơn nhanh không có trong menu. | `admin.group: 'Kho'` chỉ ở 3 collection |
| Tổng quan | 6 ô chữ: đơn mới, doanh thu, giá trị tồn, lãi gộp tháng, 10 mã sắp hết, 10 mã bán chạy. Không chọn kỳ, không so kỳ trước, không biểu đồ, không có danh sách việc cần làm. Màu viết cứng bằng mã hex. | `src/components/admin/DashboardBlocks.tsx`, `src/lib/admin/dashboard.ts` |
| Phiếu kho | Form mảng mặc định của Payload: mỗi dòng phải bấm "Add row", chọn sản phẩm trong ô thả xuống, không thấy tồn hiện tại, không thấy thành tiền từng dòng, tổng chỉ có sau khi lưu. Phiếu tồn đầu kỳ ~1.100 dòng mở bằng form này rất nặng. Nút Ghi sổ, In, Chép, Hủy là style viết thẳng trong thẻ. | `src/collections/InventoryVouchers.ts`, `src/components/admin/VoucherActions.tsx` |
| Sổ kho | Danh sách Payload thô: cột là tên trường, sản phẩm hiện bằng id/tên, không lọc theo kỳ, không có số dư dễ đọc. | `src/collections/StockMovements.ts` |
| Tồn kho | Không có màn hình. Muốn xem tồn phải mở danh sách sản phẩm hoặc tải Excel. | — |
| Nhà cung cấp | Form 5 trường, không thấy lịch sử mua. | `src/collections/Suppliers.ts` |
| Báo cáo `/nhanh/bao-cao` | Chạy đúng (4 báo cáo, tải Excel) nhưng nằm trong khung **trang khách**: có header, giỏ hàng, footer của khách. Chọn kỳ bằng hai ô ngày, không có "Tháng này / Tháng trước". Thẻ kho phải gõ tìm rồi bấm "Tìm". Không biểu đồ, không ô tổng. | `src/app/(frontend)/nhanh/bao-cao/*`, `src/app/(frontend)/layout.tsx` |
| Excel `/nhanh/excel` | Một cột chữ dài, ba form tải file giống nhau, style viết thẳng. Nhập sản phẩm ghi thẳng vào CSDL, không xem trước. | `src/app/(frontend)/nhanh/excel/*`, `src/endpoints/excel.ts` |
| Tạo đơn nhanh | Dùng tốt trên điện thoại (có e2e 390px) nhưng cũng nằm trong khung trang khách. | `src/app/(frontend)/nhanh/tao-don/*` |
| In phiếu | Trang A4 đúng mẫu, nhưng mở ra vẫn thấy header trang khách trên màn hình. | `src/app/(frontend)/nhanh/in/*` |
| Nhãn trường | Sản phẩm, Đơn hàng, Cài đặt: trường không có `label` nên hiện "Customer Name", "Stock Qty"… | `src/collections/Products.ts`, `Orders.ts`, `src/globals/SiteSettings.ts` |

Nghiệp vụ đã có và **giữ nguyên**: 6 loại phiếu (DK, NM, TL, KT, XH, KK), trạng thái Nháp → Đã ghi sổ → Đã hủy, giá vốn bình quân liên hoàn, khóa sổ, in A4, 4 báo cáo + Excel, nhập tồn đầu kỳ và kiểm kê bằng Excel.

---

## 2. Nghiên cứu: các dashboard quản lý kho có tiếng

### 2.1 Phần mềm và hệ thiết kế quốc tế

Nguồn đọc được ghi ngay cạnh. "(suy ra)" là kết luận của người nghiên cứu, không phải câu đọc được.

**Màn hình tổng quan**
- Zoho Inventory: hàng bán chạy (top 5, kèm % so kỳ trước), hàng tồn nhiều, biểu đồ đơn bán, nhà cung cấp chính, 25 lần nhận hàng gần nhất, khối **việc chờ xử lý** (chờ nhận, chờ đóng gói…), 100 hoạt động gần nhất bấm vào được. <https://www.zoho.com/inventory/help/getting-started/dashboard.html>
- inFlow: giá trị tồn, **hàng cần đặt lại**, top sản phẩm, doanh thu, khối **tạo nhanh**; mỗi ô có nút xuất CSV. <https://www.inflowinventory.com/support/cloud/dashboard>
- Katana: màn hình tồn chính là tổng quan: tồn, đã giữ, đang về, mức an toàn, giá vốn bình quân; dấu "+" trên dòng tạo luôn đơn mua. <https://support.katanamrp.com/en/articles/5966127-using-the-stock-screen>
- Odoo: danh sách tồn có giá vốn, tổng giá trị, nút Lịch sử / Bổ sung trên từng dòng. <https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/inventory/warehouses_storage/reporting/stock.html>

**Chỉ số tồn kho**
- Số ngày đủ bán = tồn ÷ số bán bình quân mỗi ngày (Shopify dùng 28 ngày; không có bán thì ghi "N/A"). <https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/default-reports/inventory-reports>
- Điểm đặt lại gợi ý = nhu cầu bình quân ngày × số ngày chờ hàng + tồn an toàn (inFlow). <https://www.inflowinventory.com/support/cloud/can-inflow-recommend-a-reorder-point-for-my-products>
- Hàng tồn lâu: Zoho chia theo khoảng ngày; Odoo chia theo lớp giá nhập. Giá bình quân không có lớp, nên dùng "số ngày từ lần xuất gần nhất" (suy ra). Không nguồn nào cho ngưỡng chuẩn; 90 ngày là lựa chọn của ta (suy ra). <https://www.zoho.com/inventory/help/reports/inventory-reports.html>
- Vòng quay tồn kho, ABC: có ích ở mức cả cửa hàng hoặc danh mục; theo từng mã thì nhiễu khi bán ít (suy ra). <https://www.shopify.com/blog/inventory-formulas>

**Form phiếu và kiểm kê**
- Kiểm kê của Odoo: một bảng sửa tại chỗ gồm Tồn sổ, Đếm được, Chênh lệch (xanh nếu thừa, đỏ nếu thiếu); số đếm được lưu nhưng chưa áp cho tới khi bấm Áp dụng. <https://www.odoo.com/documentation/17.0/applications/inventory_and_mrp/inventory/warehouses_storage/inventory_management/count_products.html>
- Điều chỉnh của Zoho: lý do chọn từ danh sách có sẵn; "Lưu nháp" hoặc "Chuyển thành đã điều chỉnh". <https://www.zoho.com/inventory/help/items/inventory-adjustments.html>
- Quét mã của inFlow: quét là thêm dòng, quét lại cùng mã thì tăng số lượng. <https://inflowinventory.com/support/cloud/how-do-i-use-a-barcode-scanner-with-inflow>
- Lịch sử tồn của Shopify: ngày, lý do, ai làm, số đổi rồi số sau khi đổi. <https://help.shopify.com/en/manual/products/inventory/managing-inventory-quantities/adjustment-history>
- Dán từ bảng tính vào lưới dòng: không sản phẩm nào trong 8 sản phẩm ghi trong tài liệu; đây là điểm ta làm hơn (suy ra).

**Bảng dữ liệu**
- Cột đầu là mã người đọc được; cố định hàng tiêu đề; lọc đang bật phải nhìn thấy. <https://www.nngroup.com/articles/data-tables/>
- Số căn phải, chữ căn trái, không căn giữa, có hàng tổng, xuống dòng thay vì cắt chữ. <https://raw.githubusercontent.com/Shopify/polaris/main/polaris.shopify.com/content/components/tables/data-table.mdx>
- Chữ số đều nhau: `font-variant-numeric: tabular-nums`. <https://alistapart.com/article/web-typography-tables/>
- Hàng cao 40px là mặc định; chỉ cột đang sắp xếp mới hiện mũi tên; tải thì dùng khung xương, không dùng vòng xoay. <https://carbondesignsystem.com/components/data-table/usage/>
- Trên 50 dòng thì phân trang; phân trang tốt hơn cuộn vô tận khi cần tìm và so sánh. <https://www.nngroup.com/articles/infinite-scrolling-tips/>
- Điện thoại: cuộn ngang trong khung bảng, khóa cột đầu và hàng tiêu đề. <https://www.nngroup.com/articles/mobile-tables/>

**Quy tắc dashboard**
- Một màn hình nhìn một lần; thứ quan trọng nhất ở góc trên trái. <https://carbondesignsystem.com/data-visualization/dashboards/>
- Tránh biểu đồ tròn, đồng hồ, 3D. <https://www.nngroup.com/articles/dashboards-preattentive/>
- Kỳ này có màu, kỳ trước màu xám; chênh lệch phải có dấu hoặc mũi tên, không chỉ màu. <https://raw.githubusercontent.com/Shopify/polaris/main/polaris.shopify.com/content/design/data-visualizations.mdx>, <https://carbondesignsystem.com/patterns/status-indicator-pattern/>
- Trạng thái trống: không để trắng, nói lý do, đưa một hành động. <https://www.nngroup.com/articles/empty-state-interface-design/>

**Chuyển động**
- 100–500 ms; việc lặp nhiều thì càng ngắn; thoát nhanh hơn vào; mặc định ease-out. <https://www.nngroup.com/articles/animation-duration/>
- Hover/nhấn 50–150 ms; không làm cả vùng lớn nhấp nháy; `prefers-reduced-motion` thì hiện ngay. <https://atlassian.design/foundations/motion>

**Tiện ích**
- Bảng lệnh Ctrl/Cmd+K, mặc định là tìm kiếm. <https://docs.github.com/en/get-started/accessibility/github-command-palette>
- Danh sách khởi động tối đa 5 bước, tự đánh dấu xong, tắt được. <https://shopify.dev/docs/apps/design/user-experience/onboarding>

Không đọc được: trợ giúp của Cin7 Core, Lightspeed (403), Square (trang rỗng); các ý từ ba nguồn này chỉ lấy từ đoạn trích tìm kiếm nên **không** dùng làm căn cứ quyết định.

### 2.2 Phần mềm bán hàng và kho của Việt Nam

Đọc từ trang hướng dẫn công khai của từng hãng. Công cụ chỉ đọc được chữ, nên thứ chỉ có trong ảnh chụp (bộ cột chính xác, màu huy hiệu) không xác nhận được. Không tìm được nguồn phàn nàn độc lập của người dùng; mục "điểm vướng" là suy ra từ giới hạn ghi trong tài liệu.

**Tổng quan**
- KiotViet: "Kết quả bán hàng hôm nay" (số hóa đơn, doanh thu, trả hàng, đều so với hôm qua), biểu đồ doanh thu, "Top 10 hàng hóa bán chạy" (đổi giữa doanh thu / số lượng), cột phải gồm "Thông báo" và "Hoạt động gần đây". <https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-bao-cao/tong-quan/>
- Nhanh.vn: chọn nhanh "hôm nay / hôm qua / tuần này / tháng này / tháng trước"; bảng doanh thu, số đơn, lợi nhuận; biểu đồ cột "Doanh thu theo thời gian"; "Sản phẩm bán chạy"; giá trị tồn kho. <https://pos.manual.nhanh.vn/pos/bao-cao/tong-quan>
- Sapo: tổng quan tự dựng, hơn 50 chỉ số, kéo thả. <https://www.sapo.vn/cap-nhat-tinh-nang/tuy-chinh-trang-tong-quan-bao-cao>

**Tên mục menu họ dùng** (người Việt đã quen): KiotViet "Hàng hóa" (Kiểm kho, Xuất hủy), "Mua hàng" (Nhập hàng, Trả hàng nhập, Nhà cung cấp), "Sổ quỹ", "Báo cáo". Sapo "Sản phẩm" > Quản lý kho, Nhập hàng, Kiểm hàng, Nhà cung cấp. Nhanh "Kho hàng" > Xuất nhập kho, Kiểm kho, Phiếu nháp, Hạn mức tồn kho, Dự báo nhập hàng. MISA eShop "Nghiệp vụ" > Nhập kho, Xuất kho, Kiểm kê kho.

**Danh sách phiếu**
- KiotViet: trạng thái "Phiếu tạm / Đã nhập hàng / Đã hủy"; lọc theo thời gian, trạng thái, người tạo; tìm theo mã phiếu, hàng, nhà cung cấp; "Xuất file" tổng quan hoặc chi tiết; thao tác trên dòng: Sao chép, Hủy. <https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-giao-dich/nhap-hang/>
- Sapo: tab nhanh + "Lưu bộ lọc" thành tab mới; ba trường trạng thái song song (đơn, nhập, thanh toán); trạng thái trống có ba nút. <https://help.sapo.vn/xem-danh-sach-don-nhap-hang-tren-phan-mem-quan-ly-ban-hang-sapo>
- Nhanh: phiếu đã sửa có dấu "(Log sửa)"; xóa phiếu có nhật ký riêng. <https://pos.manual.nhanh.vn/pos/kho-hang/lich-su-xnk>

**Form phiếu**
- KiotViet: một ô tìm nhận tên, mã, mã vạch; F6 đổi giữa nhập thường và nhập nhanh (mỗi lần quét +1); F4 tìm nhà cung cấp; nhập từ file Excel theo mẫu; cột tùy chọn Tồn kho, Giá vốn; hai nút "Lưu tạm" và "Hoàn thành". (cùng nguồn Nhập hàng ở trên)
- Sapo: "Sử dụng giá nhập gần nhất"; "Chọn nhanh" nhiều mã có lọc "tồn dưới định mức"; tối đa 500 dòng; phiếu đã nhập không sửa được, chỉ hoàn trả. <https://help.sapo.vn/thao-tac-nhap-hang-tren-phan-mem-quan-ly-ban-hang-sapo>
- MISA AMIS: phím tắt Ctrl+S cất, F3 tìm hàng, Ctrl+Shift+V **dán từ Excel**. <https://helpact.misa.vn/kb/bang_phim_tat/>
- Nhanh: khuyên tối đa 200 dòng một phiếu. <https://pos.manual.nhanh.vn/pos/kho-hang/xuat-nhap-kho/thao-tac-xuat-nhap>

**Kiểm kê**
- Nhanh: tab "Tất cả / Khớp / Thừa / Thiếu / Chưa kiểm"; tự lưu sau mỗi dòng; "Tìm sản phẩm thiếu" thêm các mã còn tồn chưa đếm; giá trị lệch = số lệch × giá vốn. <https://pos.manual.nhanh.vn/pos/kho-hang/kiem-kho>
- MISA eShop: cùng bộ tab; cột Số lượng tồn kho, Số lượng thực tế, Chênh lệch, Nguyên nhân, Xử lý. <https://helpeshop.misa.vn/kb/huong-dan-cach-kiem-ke-kho-tren-phan-mem-misa-eshop>
- KiotViet: gõ "Thực tế", hệ thống tính lệch; "Lưu tạm" rồi "Hoàn thành" (thành "Đã cân bằng kho"). <https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-hang-hoa/kiem-kho/>
- Haravan: phải xác nhận hai lần rồi mới "Cân bằng kho". <https://help.haravan.com/docs/inventory/adjust-inventory/tao-phieu-kiem-kho-va-dieu-chinh-nhanh-ton-kho-san-pham/>

**Nhà cung cấp, sổ kho, báo cáo**
- KiotViet: chi tiết nhà cung cấp có tab "Lịch sử nhập/trả hàng" và "Công nợ"; "Ngừng hoạt động" thay cho xóa. <https://www.kiotviet.vn/huong-dan-su-dung-kiotviet/retail-nha-cung-cap/nha-cung-cap/>
- Sapo: tab "Lịch sử kho" trên sản phẩm: ngày, nhân viên, thao tác, số lượng thay đổi, tồn sau thay đổi, mã chứng từ. <https://help.sapo.vn/xem-thong-tin-kho-san-pham-tren-sapo-omni>
- Nhanh: không có trang sổ kho; bấm vào số màu xanh trong báo cáo xuất nhập tồn để xuống phiếu. <https://pos.manual.nhanh.vn/pos/bao-cao/ton-kho/xuat-nhap-ton-theo-san-pham>
- Sapo, Haravan, MISA: báo cáo xuất nhập tồn tách nhập và xuất theo lý do (nhập mua, kiểm kê tăng, khách trả; xuất bán, kiểm kê giảm, trả nhà cung cấp). <https://help.sapo.vn/xem-bao-cao-xuat-nhap-ton>
- Sapo "Báo cáo lãi lỗ": cột Kỳ trước / Kỳ hiện tại / % thay đổi. <https://help.sapo.vn/bao-cao-lai-lo>

**Sắp hết, tồn lâu**
- KiotViet: "Ít nhất / Nhiều nhất" trên sản phẩm; lọc "Dưới định mức tồn"; "Đề xuất hàng nhập" điền số lượng = tồn ít nhất − tồn hiện tại. <https://kiotviet.vn/huong-dan-su-dung-kiotviet/quan-ly-giao-dich/dat-hang-nhap-web-retail>
- Sapo: báo cáo dưới định mức có cột "Cần nhập, bổ sung". <https://help.sapo.vn/xem-bao-cao-san-pham-ton-duoi-dinh-muc>
- Nhanh: "Thời gian lưu kho" có sẵn bộ lọc "Nhập lâu chưa bán được" và "Bán chậm"; "Dự báo nhập hàng" có cột "Tồn đủ bán bao nhiêu ngày". <https://pos.manual.nhanh.vn/pos/san-pham/thoi-gian-luu-kho>, <https://pos.manual.nhanh.vn/pos/kho-hang/du-bao-nhap-hang>

**Điểm vướng nên tránh** (suy ra từ giới hạn trong tài liệu): ba trường trạng thái song song trên một phiếu (Sapo); xác nhận nhiều bước (Haravan); file xuất gửi qua email, giới hạn 20.000 dòng, số liệu chậm một ngày (Sapo); tổng quan 50 chỉ số tự dựng (Sapo); cột thuế và phân bổ lúc nào cũng hiện (MISA).

Không đọc được: phần thân trang tổng quan của Sapo; tài liệu tổng quan của MISA eShop và Haravan; cột thẻ kho của KiotViet; màu huy hiệu trạng thái của mọi hãng.

### 2.3 Rút ra cho cửa hàng (1.100 mã, 1–3 người, một kho)

| # | Làm gì | Học từ | Vì sao hợp |
|---|---|---|---|
| 1 | Dải **"Việc hôm nay"** đầu trang Tổng quan: mỗi việc là một câu có số, bấm vào ra danh sách đã lọc | Zoho (Pending Actions) | Chủ mở máy là biết làm gì trước |
| 2 | Màn hình **Tồn kho** có lọc "Sắp hết", "Hết", "Tồn âm", "Tồn lâu", "Chưa có giá vốn" và nút tạo phiếu nhập từ các mã đã chọn | Katana, inFlow | Một màn hình để quyết định nhập hàng |
| 3 | Kiểm kê hiện **Tồn sổ / Thực đếm / Chênh lệch** có dấu và màu; lưu nháp rồi mới ghi sổ | Odoo | Đếm dở có thể nghỉ, không sợ sai sổ |
| 4 | Giữ vòng đời Nháp → Đã ghi sổ → Đã hủy (đã có), thể hiện rõ bằng dấu trạng thái | Zoho | Bảo vệ giá vốn bình quân |
| 5 | Sổ kho theo dòng: lúc nào, chứng từ, lý do, ai, đổi bao nhiêu, còn bao nhiêu | Shopify | Trả lời câu "sao tồn lại sai" |
| 6 | Lưới dòng phiếu: gõ tìm mã/tên, Enter thêm dòng, quét mã là thêm, quét lại thì +1 | inFlow | Nhập 20 dòng không cần chuột |
| 7 | **Dán từ Excel** thẳng vào phiếu (SKU, số lượng, đơn giá) | — (ta làm hơn) | Kế toán sống trong Excel |
| 8 | 4 ô chỉ số có so sánh kỳ trước, chọn kỳ nhanh | Polaris, Shopify | Biết hôm nay hơn hay kém |
| 9 | Tab trạng thái có đếm số + chip lọc trên danh sách phiếu | Polaris | Tìm phiếu nháp trong 1 lần bấm |
| 10 | Bảng: tiêu đề dính, số căn phải, hàng tổng, 40–44px, phân trang | Carbon, Polaris, NN/g | Đọc số nhanh, ít nhầm |
| 11 | "Số ngày đủ bán" và "Tồn lâu" là cột + bộ lọc, không làm trang riêng | Shopify | Rẻ, đủ dùng |
| 12 | Ctrl+K: tìm mã hàng, số phiếu, mã đơn, nhà cung cấp, và lệnh "Tạo phiếu nhập" | GitHub, Linear | 1.100 mã thì tìm là cách đi nhanh nhất |
| 13 | Trạng thái trống có hướng dẫn và một nút | NN/g, Polaris | Người mới không bị lạc |
| 14 | Danh sách khởi động 5 bước trên Tổng quan (tồn đầu kỳ, nhà cung cấp, phiếu nhập đầu, kiểm kê đầu, khóa sổ tháng đầu), tự ẩn khi xong | Shopify | Đang ở giai đoạn chuyển đổi sang kho có giá vốn |
| 15 | Mọi bảng có "Tải Excel"; báo cáo ghi rõ kỳ | inFlow, Zoho | Kế toán cần file |
| 16 | Kiểm kê có tab **Tất cả / Khớp / Thừa / Thiếu / Chưa đếm**; "Chưa đếm" liệt kê mã còn tồn chưa có trên phiếu | Nhanh.vn, MISA eShop | 1.100 mã, dễ sót mã mà không biết |
| 17 | Điền sẵn **giá nhập gần nhất** khi thêm dòng phiếu nhập | Sapo | Bớt gõ, dễ thấy giá đổi |
| 18 | Phím tắt quen tay người dùng MISA/KiotViet: Ctrl+S lưu, F3 tới ô tìm hàng, F4 tới ô nhà cung cấp | MISA AMIS, KiotViet | Kế toán đã thuộc |
| 19 | Từ số trong báo cáo đi xuống chứng từ: dòng NXT mở thẻ kho, dòng thẻ kho mở sổ kho lọc theo số chứng từ | Nhanh.vn | Đối chiếu không phải tìm lại |
| 20 | Hai nút, hai trạng thái trên phiếu ("Lưu nháp", "Ghi sổ"), không có bước duyệt | KiotViet | Ba người không cần quy trình duyệt |

### 2.4 Không làm

- Biểu đồ tròn, đồng hồ đo, 3D.
- Kéo thả sắp xếp ô trên Tổng quan: tốn công, 1–3 người không cần.
- Cuộn vô tận ở danh sách phiếu và sổ kho.
- Sửa phiếu nhiều dòng trong hộp thoại.
- Tồn lâu theo lớp giá nhập: giá bình quân không có lớp.
- ABC, vòng quay theo từng mã; nhiều kho; phân quyền theo vai trò (spec giữ "cùng quyền").
- Số chạy đếm lên, hiệu ứng khi cuộn, thẻ nhấc lên khi rê chuột.
- Ba trường trạng thái song song trên một phiếu; xác nhận nhiều bước; tổng quan tự dựng.

### 2.5 Để sau (có giá trị, nhưng cần đổi schema hoặc đổi nghiệp vụ nên ngoài đợt này)

- Báo cáo nhập–xuất–tồn tách nhập/xuất theo lý do (Sapo, MISA): đổi `stockSummary` và file Excel kế toán đang dùng; hỏi kế toán trước.
- Công nợ và tab "Công nợ" của nhà cung cấp (KiotViet): thuộc kế hoạch 2.
- Đề xuất số lượng nhập, định mức tối đa (KiotViet, Nhanh): cần thêm trường trên sản phẩm.
- Đính kèm ảnh hóa đơn vào phiếu nhập (Nhanh): cần thêm trường.
- Tin báo hàng sắp hết mỗi sáng qua Zalo Bot (KiotViet có bản tin sáng): làm sau khi Zalo Bot chạy thật.
- "Ngừng giao dịch" thay cho xóa nhà cung cấp (KiotViet, Sapo): cần thêm trường; hiện đã chặn xóa nhà cung cấp có phiếu.
- In tem mã vạch từ phiếu nhập (KiotViet): chờ câu trả lời về máy quét (mục 10, câu 4).

---

## 3. Quyết định kiến trúc

1. **Một vỏ: Payload admin.** Không dựng khu quản lý thứ hai. Lý do: chủ nghĩ theo "menu trái"; hai vỏ là hai menu phải giữ khớp nhau.
2. **Màn hình nghiệp vụ là custom view** đăng ký trong `admin.components.views` (đã kiểm: `payload/dist/config/types.d.ts` dòng 771). Đường dẫn:

   | Màn hình | URL | Khóa view |
   |---|---|---|
   | Tổng quan | `/admin` | `dashboard` (thay view có sẵn) |
   | Phiếu kho, danh sách | `/admin/kho/phieu` | `khoPhieu` |
   | Phiếu kho, tạo/sửa/xem | `/admin/kho/phieu/moi?type=…`, `/admin/kho/phieu/:id` | `khoPhieuDoc` |
   | Tồn kho | `/admin/kho/ton-kho` | `khoTon` |
   | Sổ kho | `/admin/kho/so-kho` | `khoSo` |
   | Báo cáo | `/admin/bao-cao` | `baoCao` |
   | Excel | `/admin/excel` | `excel` |
   | Tạo đơn nhanh | `/admin/tao-don` | `taoDon` |

3. **Collection `inventory-vouchers` và `stock-movements` ẩn khỏi giao diện Payload** (`admin.hidden: true`). REST và Local API không đổi. Nhà cung cấp, Sản phẩm, Đơn hàng… vẫn dùng danh sách/form của Payload, đã đổi màu và có nhãn tiếng Việt.
4. **Menu trái tự viết** (`admin.components.Nav`), dùng lại `NavWrapper`, `NavHamburger` từ `@payloadcms/next/client` và `Logout`, `useNav` từ `@payloadcms/ui` (đã kiểm các export này có ở bản 3.96.0).
5. **Dữ liệu màn hình:** server component gọi hàm trong `src/lib/staff/*` qua Local API hoặc SQL đọc, theo cách `src/lib/inventory/reportData.ts` đang làm. Lọc, sắp xếp, phân trang nằm trên URL (`?status=&q=&page=`), form GET thuần, không cần JS để đổi bộ lọc.
6. **Endpoint JSON chỉ khi trình duyệt phải gọi** (gõ tìm, huy hiệu menu, xem trước ghi sổ). Tất cả nằm dưới `/api/staff/*`, khai báo ở cấp gốc `endpoints` của Payload config, mỗi endpoint một file.
7. **Ghi dữ liệu dùng cái đã có:** lưu nháp bằng REST của Payload (`POST`/`PATCH /api/inventory-vouchers`), ghi sổ/hủy/chép bằng 3 endpoint hiện có. Mọi kiểm tra nghiệp vụ vẫn ở hook và service.
8. **Không đổi schema, không thêm migration.**
9. **Đường dẫn cũ chuyển hướng:** `/nhanh/bao-cao`, `/nhanh/excel`, `/nhanh/tao-don` → URL mới, giữ nguyên query. `/nhanh/in/*` giữ URL, chuyển sang nhóm route riêng không có khung trang khách.
10. **Để các task chạy song song không đụng nhau:** task T3 đăng ký sẵn mọi view, mọi provider, mọi endpoint `/api/staff/*` với thân tạm ("Đang xây dựng" / 501) và chạy `pnpm generate:importmap` một lần. Task sau chỉ thay nội dung file của mình, không sửa `payload.config.ts`, `importMap.js`, `src/admin/*`.

Điều cần biết khi làm với Payload 3.96.0 (đã kiểm trong `node_modules`):
- `DefaultTemplate` import từ `@payloadcms/next/templates` (tài liệu mới ghi `@payloadcms/ui/rsc`; bản đang cài chưa có ở đó).
- View thay `dashboard` được Payload bọc sẵn `DefaultTemplate`; view khóa tự đặt thì **không**, phải tự bọc. Đọc `node_modules/@payloadcms/next/dist/views/Root/getRouteData.js` để thấy `templateType` của từng trường hợp trước khi viết `StaffView`.
- Mọi route dưới `/admin` (trừ login, forgot…) bị chặn nếu chưa đăng nhập (`views/Root/index.js` dòng 125). Vẫn kiểm `req.user` trong `staffCtx` làm lớp thứ hai.
- Gói dịch `@payloadcms/translations` mới là phụ thuộc gián tiếp: phải `pnpm add @payloadcms/translations@3.96.0` rồi `import { vi } from '@payloadcms/translations/languages/vi'`.
- Biến CSS của Payload: `--theme-elevation-0…1000`, `--theme-bg`, `--theme-text`, `--theme-input-bg`, `--theme-success-*`, `--theme-border-color`, `--font-body`, `--font-mono`, `--style-radius-s/m/l`, `--nav-width`, `--base-body-size` (13). Xem `node_modules/@payloadcms/ui/dist/scss/app.scss` và `colors.scss`. Ghi đè trong `@layer payload-default` hoặc `:root` của `custom.scss`.
- Next 16 ở repo này khác bản phổ biến: đọc `node_modules/next/dist/docs/` trước khi viết (xem `web/AGENTS.md`).

---

## 4. Thiết kế

### 4.1 Hướng thiết kế

Người dùng: chủ cửa hàng (lớn tuổi, hay dùng điện thoại ở quầy), một người bán, một kế toán quen Excel. Việc chính của trang: **lập chứng từ nhanh và đọc số không nhầm**.

Ý tưởng: **cuốn sổ kho được số hóa**. Lấy từ thế giới của kế toán kho chứ không lấy từ mẫu dashboard SaaS:
- Số phiếu và SKU là "mã đóng trên giấy": chữ đơn cách IBM Plex Mono (`NM-2612-0007`).
- Trạng thái phiếu là **con dấu**: "Đã ghi sổ" đóng nghiêng nhẹ, viền mực; "Nháp" viền nét đứt; "Đã hủy" gạch ngang.
- Bảng có đường kẻ ngang mảnh như sổ, số căn phải, hàng tổng đậm.
- Một điểm nhấn duy nhất: lúc ghi sổ thành công, con dấu **đóng xuống** (mục 4.5, H1). Mọi thứ khác yên.

Tránh (dấu hiệu giao diện làm theo mẫu): lưới thẻ bo tròn giống hệt nhau có bóng xám; nhãn IN HOA giãn chữ trên mỗi tiêu đề; ô "số to + nhãn nhỏ + nền chuyển màu" làm hero; mũi tên "→" sau chữ nút; đánh số 01/02/03 cho thứ không phải trình tự.

"Màu sáng" theo yêu cầu của chủ: nền sáng, bề mặt trắng, mỗi loại phiếu và mỗi nhóm việc có một nền màu nhạt riêng (lấy từ các token `--c-tint-*` đã có ở trang khách). Màu cam thương hiệu chỉ dành cho **một** nút chính trên mỗi màn hình.

### 4.2 Token

Dùng lại `src/styles/tokens.css` (mực `#273449`, nền `#ffffff`, canvas `#f6f7f9`, cam `#f7941d`, xanh tồn `#0f7d45`, đỏ `#b42318`, hổ phách `#b45309`, các `--c-tint-1…6`, `--radius-*`, `--ease-out`, `--ease-drawer`). Thêm file `src/styles/staff-tokens.css`:

```css
:root {
  /* Trạng thái trong quản trị. Cặp chữ/nền phải qua tests/unit/tokens.spec.ts (4.5:1). */
  --c-info: #1d4ed8;        --c-info-soft: #eaf1fc;   /* đặt bằng: DK, KK; thông tin */
  --c-ok-soft: #e6f4ef;     /* nền cho --c-stock: nhập, đã ghi sổ */
  --c-warn-soft: #fff2e0;   /* nền cho --c-preorder: nháp, cảnh báo. #fff0dc chỉ đạt 4,48:1 (đo ở T0), #fff2e0 đạt 4,55:1 */
  --c-danger-soft: #fdecea; /* nền cho --c-sale: xuất, hủy */
  --c-neutral-soft: #eceff5;/* nền cho --c-out: đã hủy, không đổi */

  /* Biểu đồ: kỳ này, lãi gộp, kỳ trước. */
  --c-chart-a: #2563eb;  --c-chart-b: #0f7d45;  --c-chart-prev: #cfd5de;

  /* Nhịp chuyển động của quản trị. */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --dur-press: 120ms;  --dur-fast: 150ms;  --dur-base: 200ms;  --dur-sheet: 280ms;

  /* Khoảng cách 4/8. */
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px; --sp-6: 32px;
  --row-h: 44px;          /* hàng bảng; 40px khi (pointer: fine) */
  --z-sticky: 10; --z-popover: 40; --z-dialog: 100; --z-toast: 1000;
}
```

Giá trị hex là đề xuất; nếu cặp nào không đạt tương phản thì chỉnh giá trị cho đạt, không nới bài test.

Màu theo nghĩa (không dùng màu làm tín hiệu duy nhất: luôn kèm chữ hoặc biểu tượng):

| Nghĩa | Chữ / viền | Nền | Dùng cho |
|---|---|---|---|
| Vào kho, tốt | `--c-stock` | `--c-ok-soft` | NM, KT, số dương, "Đã ghi sổ", "Còn hàng" |
| Ra kho, nguy hiểm | `--c-sale` | `--c-danger-soft` | TL, XH, số âm, "Hết hàng", nút Hủy phiếu |
| Đặt bằng, thông tin | `--c-info` | `--c-info-soft` | DK, KK, ghi chú thông tin |
| Cần chú ý | `--c-preorder` | `--c-warn-soft` | "Nháp", "Sắp hết", cảnh báo thiếu giá vốn |
| Không còn hiệu lực | `--c-out` | `--c-neutral-soft` | "Đã hủy" |
| Hành động chính | `--c-on-accent` trên `--c-accent` | — | một nút chính mỗi màn hình |

### 4.3 Chữ

- IBM Plex Sans (400, 500, 600) cho mọi chữ; IBM Plex Mono (400, 500) **chỉ** cho số phiếu, SKU, mã đơn.
- Tiền và số lượng: Plex Sans + `font-variant-numeric: tabular-nums lining-nums`, căn phải. Tiền viết `12.400.000 ₫` bằng `formatVnd` có sẵn (`src/lib/domain/money.ts`).
- Thang chữ: 13 (chú thích), 14 (bảng), 15 (thân), 17 (tiêu đề khối), 22 (tiêu đề trang), 28 (số chỉ số lớn). Ô nhập trên điện thoại 16px để iOS không tự phóng to.
- Tiêu đề: 500–600, không IN HOA. Dòng chữ dài tối đa ~75 ký tự.

### 4.4 Thành phần dùng chung (`src/components/staff/ui/`)

Task T2 làm; các task sau chỉ dùng, không tự vẽ lại.

| Thành phần | Chữ ký | Ghi chú |
|---|---|---|
| `PageHeader` | `{ title: string; crumbs?: { label: string; href?: string }[]; description?: string; actions?: ReactNode }` | Tiêu đề trang + hành động bên phải; trên điện thoại hành động xuống dòng |
| `Button` | `{ variant?: 'primary' \| 'secondary' \| 'ghost' \| 'danger'; size?: 'md' \| 'lg'; href?: string; busy?: boolean; icon?: ReactNode } & ButtonHTMLAttributes` | `href` thì render `<Link>`; `busy` khóa nút và hiện vòng xoay nhỏ |
| `StatusBadge` | `{ tone: 'ok' \| 'danger' \| 'info' \| 'warn' \| 'neutral'; stamp?: boolean; children }` | `stamp` cho kiểu con dấu |
| `VoucherStatus` | `{ status: VoucherStatus }` | Nháp (warn, viền đứt), Đã ghi sổ (ok, dấu), Đã hủy (neutral, gạch) |
| `VoucherTypeChip` | `{ type: VoucherType }` | Hiện `NM · Nhập mua` kèm biểu tượng mũi tên vào/ra/bằng |
| `DataTable<T>` | `{ columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string \| number; rowHref?: (r: T) => string; footer?: ReactNode; empty: ReactNode; caption: string; sort?: { key: string; dir: 'asc' \| 'desc'; hrefFor: (key: string) => string }; stickyFirst?: boolean }` với `Column<T> = { key: string; header: string; align?: 'left' \| 'right'; sortable?: boolean; width?: string; cell: (r: T) => ReactNode }` | Server component. Khung cuộn ngang có `role="region"`, `tabIndex=0`, tiêu đề dính, `aria-sort` |
| `Tabs` | `{ items: { key: string; label: string; href: string; count?: number }[]; active: string; label: string }` | Link thật; vạch chỉ trượt bằng transform (H4) |
| `FilterBar` | `{ children; resetHref: string; active: number }` | `<form method="get">`; hiện "Xóa lọc (n)" khi có lọc |
| `PeriodPicker` | `{ range: ResolvedRange; keep: Record<string, string \| undefined>; presets?: RangeKey[] }` | Nút chọn nhanh + hai ô ngày cho "Tùy chọn" |
| `Pagination` | `{ page: number; pageSize: number; total: number; hrefFor: (p: number) => string }` | "Trang 2 / 9 · 214 phiếu" |
| `StatTile` | `{ label: string; value: string; delta?: { pct: number \| null; goodWhen: 'up' \| 'down' }; hint?: string; href?: string; tone?: 'ok' \| 'info' \| 'warn' \| 'danger' }` | Chênh lệch có mũi tên + dấu + màu |
| `Notice` | `{ tone: 'info' \| 'warn' \| 'danger' \| 'ok'; title?: string; children; action?: ReactNode }` | `role="status"` hoặc `alert` với `danger` |
| `EmptyState` | `{ title: string; body: string; action?: ReactNode }` | Một hành động |
| `Dialog` | `{ open: boolean; onClose: () => void; title: string; children; footer: ReactNode; tone?: 'danger' }` | `<dialog>` gốc, bẫy tiêu điểm của trình duyệt, Esc đóng |
| `Combobox<T>` | `{ items: T[]; keys: string[]; toLabel: (t: T) => string; render: (t: T) => ReactNode; onPick: (t: T) => void; placeholder: string; label: string; autoFocus?: boolean }` | Client. `fuse.js` + bỏ dấu tiếng Việt; mẫu ARIA combobox; ↑ ↓ Enter Esc |
| `BarChart` | `{ data: { label: string; a: number; b?: number; prev?: number }[]; aLabel: string; bLabel?: string; format: (n: number) => string; summary: string }` | SVG tự vẽ; luôn kèm `<details>` "Xem dạng bảng" |
| `Skeleton` | `{ rows?: number; height?: number }` | H7 |
| `fmt.ts` | `qty(n)`, `signedQty(n)`, `money(n)`, `signedMoney(n)`, `pct(n \| null)`, `dmy(isoDay)`, `dmyHm(iso)` | Dấu trừ dùng ký tự `−`, số dương có `+` ở các cột "đổi" |

### 4.5 Hiệu ứng

Nguyên tắc: việc càng lặp nhiều càng ít chuyển động; chỉ đổi `transform` và `opacity` (và màu nền với H3, H10, H11); thoát nhanh hơn vào; không dùng `ease-in`; rê chuột chỉ áp dụng trong `@media (hover: hover) and (pointer: fine)`; `prefers-reduced-motion: reduce` thì bỏ dịch chuyển, giữ mờ dần. Thao tác bằng bàn phím không có hoạt ảnh.

| Mã | Ở đâu | Làm gì | Thông số |
|---|---|---|---|
| H1 | Ghi sổ thành công | Con dấu "Đã ghi sổ" đóng xuống | `scale(1.25) rotate(-6deg)` + `opacity 0` → `scale(1) rotate(-3deg)`, 260ms `--ease-out`, một lần |
| H2 | Mọi nút | Nhấn lún | `:active { transform: scale(.97) }`, `--dur-press` |
| H3 | Thêm dòng vào phiếu | Dòng mới loé nền `--c-soft` rồi tắt | chuyển `background-color` 500ms, không dịch chuyển |
| H4 | Tab | Vạch chỉ trượt sang tab mới | `transform` `--dur-base` `--ease-in-out` |
| H5 | Hộp thoại; ngăn kéo trên điện thoại | Hộp thoại `scale(.97)`+mờ → rõ, giữa màn hình; ngăn kéo trượt từ đáy | hộp thoại 180ms `--ease-out`, thoát 140ms; ngăn kéo `--dur-sheet` `--ease-drawer` |
| H6 | Danh sách gợi ý, menu "Tạo phiếu" | Nở ra từ chỗ bấm (`transform-origin` theo nút) | `scale(.97)`+mờ, 140ms; mở do gõ phím thì hiện ngay |
| H7 | Báo cáo, bảng đang tải quá 300ms | Khung xương lấp lánh | `linear` 1.2s lặp; reduced-motion: đứng yên |
| H8 | Biểu đồ cột lần đầu hiện | Cột mọc từ chân | `scaleY(.6)`+mờ → đủ, 240ms, lệch nhau 12ms, tổng ≤ 400ms |
| H9 | Huy hiệu số ở menu | Số đổi thì mờ chuyển | 150ms `opacity` |
| H10 | Vùng thả file Excel | Kéo file vào: viền đứt chuyển cam, nền `--c-soft` | 150ms màu; đang tải: thanh tiến trình `linear` |
| H11 | Hàng bảng | Rê chuột đổi nền; hàng đang mở có vạch cam 3px bên trái | 100ms màu nền |
| H12 | Thông báo thành công | Dấu tích vẽ nét | `stroke-dashoffset` 300ms, một lần |

Không làm: số đếm lên, hiệu ứng khi cuộn trang, thẻ nhấc lên khi rê, hoạt ảnh khi sắp xếp/lọc bảng, hoạt ảnh trên số mà người dùng đang đọc hay đang gõ, hoạt ảnh mở bảng lệnh Ctrl+K.

### 4.6 Menu trái

```
[dấu logo]  Quốc Khánh Computer
[ Tìm mã hàng, số phiếu, mã đơn…        Ctrl K ]

  Tổng quan
Bán hàng
  Đơn hàng                    (3)   ← đơn mới
  Tạo đơn nhanh
  Yêu cầu tư vấn
Kho
  Phiếu kho                   (2)   ← phiếu nháp
  Tồn kho                    (14)   ← mã sắp hết + hết
  Sổ kho
  Nhà cung cấp
Báo cáo
  Báo cáo kho và lãi gộp
  Nhập / xuất Excel
Hàng hóa
  Sản phẩm · Danh mục · Hãng · Ảnh
Nội dung
  Bài viết · Trang
Hệ thống
  Cài đặt cửa hàng · Người dùng · Nhật ký sửa đổi · Nhật ký truy cập
────────────
  Xem trang khách (mở tab mới)
  [tên người dùng]            Đăng xuất
```

- Mỗi mục có biểu tượng Phosphor (nét `regular`, 20px) + chữ. Mục đang mở: nền `--c-soft`, chữ `--c-ink` đậm 600, vạch cam bên trái; có `aria-current="page"`.
- Tên nhóm: chữ thường 13px màu `--c-muted`, không IN HOA.
- Huy hiệu lấy từ `GET /api/staff/todo`, gọi khi mở trang và mỗi 60 giây khi tab đang hiện; đọc cho trình đọc màn hình là "Đơn hàng, 3 đơn mới".
- Dưới 1024px menu thành ngăn kéo (dùng cơ chế sẵn có của `NavWrapper`).
- "Đăng xuất" tách riêng ở cuối.

### 4.7 Từng màn hình

Wireframe là bố cục ở màn hình ≥ 1280px. Dưới 720px: các cột xếp dọc, bảng cuộn ngang trong khung của nó, trang không được cuộn ngang.

#### a. Tổng quan (`/admin`)

```
Tổng quan                              [Hôm nay][7 ngày][Tháng này][Tháng trước]
┌ Việc hôm nay ──────────────────────────────────────────────────────────────┐
│ ● 3 đơn mới chờ xác nhận          ● 2 phiếu kho nháp chưa ghi sổ            │
│ ● 14 mã sắp hết, 3 mã hết hàng    ● 5 mã có tồn nhưng chưa có giá vốn       │
│ (không còn việc nào: "Không có việc tồn đọng.")                             │
└────────────────────────────────────────────────────────────────────────────┘
┌ Doanh thu ─────┐┌ Lãi gộp ───────┐┌ Số đơn chốt ───┐┌ Giá trị tồn kho ─────┐
│ 48.200.000 ₫   ││ 9.140.000 ₫    ││ 23             ││ 1.284.500.000 ₫      │
│ ▲ +12% kỳ trước││ ▼ −4% · 19,0%  ││ ▲ +3           ││ 1.087 mã · giá vốn BQ│
└────────────────┘└────────────────┘└────────────────┘└──────────────────────┘
┌ Doanh thu và lãi gộp theo ngày ───────────┐┌ Cần nhập hàng ────────────────┐
│ [cột: doanh thu · đường: lãi gộp]         ││ SKU   Tên        Tồn  Đủ bán  │
│ (Xem dạng bảng)                           ││ …8 dòng…   [Tạo phiếu nhập]   │
└───────────────────────────────────────────┘└───────────────────────────────┘
┌ Bán chạy trong kỳ ───┐┌ Giá trị tồn theo danh mục ┐┌ Vừa xảy ra ───────────┐
│ thanh ngang, 8 mã    ││ thanh ngang, 6 nhóm + Khác││ 10 dòng: giờ, ai, gì  │
└──────────────────────┘└───────────────────────────┘└───────────────────────┘
Sổ đã khóa đến hết 30/11/2026 · Đổi ngày khóa sổ
```

- "Việc hôm nay" là khối đầu tiên, mỗi việc là một câu, bấm ra danh sách đã lọc. Việc có số 0 thì không hiện.
- Kỳ nằm trên URL `?range=today|7d|month|last-month`; mặc định `month`.
- Doanh thu = tổng tiền đơn đã chốt trong kỳ (gồm VAT, như hiện nay). Lãi gộp = doanh thu chưa VAT trừ giá vốn; ghi chú thích ngay dưới số. Giá trị tồn không theo kỳ.
- Cảnh báo có sẵn giữ lại: đơn chưa báo được qua Zalo; dòng bán chưa có giá vốn.
- Khi chưa có phiếu DK nào đã ghi sổ: hiện "Bắt đầu dùng kho" 5 bước thay cho khối biểu đồ (tồn đầu kỳ → nhà cung cấp → phiếu nhập đầu tiên → kiểm kê → khóa sổ tháng), bước nào xong tự đánh dấu.

#### b. Phiếu kho, danh sách (`/admin/kho/phieu`)

```
Phiếu kho                                                    [Tạo phiếu ▾]
[Tất cả 214][Nháp 2][Đã ghi sổ 205][Đã hủy 7]
Loại [Tất cả ▾]  Từ [__] đến [__]  Nhà cung cấp [▾]  Tìm [số phiếu, số hóa đơn]  [Lọc]  Xóa lọc (2)
┌───────────────┬──────────────┬──────────┬──────────────────┬─────┬─────────────┬───────────┐
│ Số phiếu      │ Loại         │ Ngày     │ Đối tượng        │Dòng │   Tổng cộng │ Trạng thái│
│ NM-2612-0007  │ ↓ Nhập mua   │20/12/2026│ Tấn Hưng         │  12 │ 18.640.000 ₫│ ĐÃ GHI SỔ │
│ (chưa có số)  │ = Kiểm kê    │19/12/2026│ —                │ 340 │           — │ Nháp      │
└───────────────┴──────────────┴──────────┴──────────────────┴─────┴─────────────┴───────────┘
Trang 1 / 9 · 214 phiếu
```

- "Tạo phiếu" mở menu 6 loại, mỗi loại một dòng giải thích ngắn ("Nhập mua: hàng về từ nhà cung cấp, có hóa đơn").
- Bấm cả hàng để mở phiếu. Mặc định sắp theo ngày chứng từ mới nhất, 25 dòng một trang.
- Phiếu nháp chưa có số: hiện "(chưa có số)" màu `--c-muted`.
- Trống: "Chưa có phiếu nào. Bắt đầu bằng phiếu tồn đầu kỳ." + nút "Nhập tồn đầu kỳ từ Excel".

#### c. Phiếu kho, soạn và xem (`/admin/kho/phieu/:id`, `/admin/kho/phieu/moi?type=`)

```
Phiếu kho › Nhập mua                                  Nháp      [In] [Lưu nháp] [Ghi sổ]
┌ Thông tin ────────────────────────────────────────────────────────────────────────┐
│ Ngày chứng từ [20/12/2026]   Nhà cung cấp [Tấn Hưng ▾] (+ thêm mới)               │
│ Ký hiệu HĐ [1C26TTH]  Số HĐ [0001234]  Ngày HĐ [19/12/2026]                       │
└───────────────────────────────────────────────────────────────────────────────────┘
[ Thêm sản phẩm: gõ SKU hoặc tên, hoặc quét mã…            ]   [Dán từ Excel]
┌──┬──────────┬───────────────────────┬─────┬──────┬───────────┬──────┬─────────────┬──┐
│# │ SKU      │ Tên hàng              │ Tồn │  SL  │  Đơn giá  │ VAT  │  Thành tiền │  │
│1 │ G304-BK  │ Chuột Logitech G304   │   4 │ [10] │ [620.000] │ [8]% │ 6.200.000 ₫ │ ✕│
│  │          │ giá nhập gần nhất 615.000 ₫                                          │  │
└──┴──────────┴───────────────────────┴─────┴──────┴───────────┴──────┴─────────────┴──┘
                                                   Tiền hàng      17.259.259 ₫
                                                   Thuế GTGT       1.380.741 ₫
                                                   Tổng cộng      18.640.000 ₫
```

- Trường đầu phiếu theo loại, đúng như collection hiện có: NM/TL có nhà cung cấp + hóa đơn; TL thêm phiếu nhập gốc; KT có đơn hàng gốc; XH có lý do; DK/KK chỉ có ngày.
- Ô chọn ở đầu phiếu gõ là tìm, lấy dữ liệu bằng REST Payload có sẵn: nhà cung cấp (`GET /api/suppliers?limit=0&depth=0`, kèm "+ Thêm nhà cung cấp" mở hộp thoại 5 trường rồi `POST /api/suppliers`), phiếu nhập gốc (`GET /api/inventory-vouchers?where[type][equals]=purchase&where[status][equals]=posted&where[code][like]=…`), đơn hàng gốc (`GET /api/orders?where[code][like]=…`).
- Phiếu KT: chọn đơn gốc xong thì ô "Thêm sản phẩm" chỉ gợi ý các mã có trong đơn đó, kèm số đã bán. Phiếu TL có phiếu nhập gốc: nút "Lấy dòng từ phiếu gốc" chép mã và đơn giá của phiếu đó, số lượng để trống cho người dùng điền.
- Lưới dòng theo loại: DK có SL + đơn giá vốn; NM/TL có SL + đơn giá chưa VAT + VAT (đơn giá điền sẵn giá nhập gần nhất); KT/XH chỉ SL; **KK** hiện `Tồn sổ | Thực đếm | Chênh lệch | Giá trị chênh`, chênh lệch có dấu, màu và chữ "Thừa"/"Thiếu".
- Riêng KK: tab trong phiếu **Tất cả / Khớp / Thừa / Thiếu / Chưa đếm** có đếm số. Tab "Chưa đếm" **không phải dòng phiếu**: nó liệt kê các mã có tồn khác 0 chưa nằm trên phiếu (tính tại trình duyệt từ danh mục sản phẩm trừ đi các dòng đang có), mỗi mã có ô "Thực đếm"; gõ số vào là mã đó thành một dòng phiếu thật. Không lưu dòng trống, vì trường Số lượng là bắt buộc trên server. Hộp thoại ghi sổ nhắc: "Còn 12 mã có tồn chưa đếm. Các mã này giữ nguyên tồn." (nhắc, không chặn: phiếu kiểm kê chỉ đặt tồn cho mã có trên phiếu).
- Lưu nháp cần ít nhất một dòng và mọi dòng có số lượng (server bắt buộc). Chưa đủ thì nút "Lưu nháp" mờ, kèm chú thích nói còn thiếu gì; ô thiếu có viền đỏ và chữ "Nhập số lượng" ngay dưới.
- Bàn phím: mở phiếu thì con trỏ ở ô "Thêm sản phẩm". Gõ → danh sách gợi ý (SKU, tên, tồn) → ↑↓ chọn → Enter thêm dòng, con trỏ vào SL → Enter sang Đơn giá (nếu có) → Enter quay lại ô thêm. Mã đã có trên phiếu: không thêm dòng trùng, nhảy tới dòng đó và +1 (máy quét mã chạy được nhờ quy tắc này). Phím tắt: Ctrl+S lưu nháp, F3 về ô "Thêm sản phẩm", F4 tới ô nhà cung cấp; danh sách phím tắt nằm trong chú thích nhỏ dưới lưới.
- "Dán từ Excel": hộp thoại có ô dán; mỗi dòng `SKU <tab> số lượng [<tab> đơn giá]`; hiện xem trước "Thêm 18 dòng, 2 dòng lỗi" kèm lý do từng dòng rồi mới thêm.
- Tổng tính ngay trên trình duyệt để xem; số lưu là số server tính (`voucherBeforeChange`). Sau khi lưu, hiển thị số của server.
- "Ghi sổ" chỉ bấm được khi đã lưu. Bấm thì gọi xem trước, mở hộp thoại: danh sách vấn đề (nếu có thì không cho ghi) hoặc tóm tắt tác động: "Tồn tăng 24 chiếc ở 12 mã. Giá trị tồn tăng 17.259.259 ₫." Phiếu lùi ngày thêm: "Phiếu lùi ngày 05/12/2026: giá vốn các lần xuất sau ngày này sẽ được tính lại." Nút xác nhận ghi "Ghi sổ"; xong thì thông báo "Đã ghi sổ NM-2612-0007" và H1.
- Phiếu đã ghi sổ / đã hủy: chỉ đọc; con dấu; khối "Lịch sử" (ai lập, ai ghi sổ, ai hủy, lúc nào, lý do); khối "Dòng sổ kho của phiếu"; hành động: In, Chép thành phiếu mới, Hủy phiếu (hộp thoại bắt nhập lý do, nút "Xác nhận hủy" màu đỏ, nút kia là "Giữ phiếu").
- Phiếu chép có ngày chứng từ trước hôm nay: hiện `Notice warn` "Phiếu chép giữ ngày 05/11/2026. Đổi ngày nếu đây là phiếu mới."
- Rời trang khi chưa lưu: hỏi lại. Lưu bị từ chối vì phiếu đã ghi sổ ở tab khác: "Phiếu này đã được ghi sổ ở nơi khác. Tải lại để xem." và giữ nguyên dữ liệu đang gõ trên màn hình.
- Trên 200 dòng: lưới chia 100 dòng một trang, có ô tìm trong phiếu; lưu vẫn gửi đủ mọi dòng.
- Điện thoại: mỗi dòng là một khối xếp dọc; thanh dính đáy có Tổng cộng + Lưu nháp + Ghi sổ.

#### d. Tồn kho (`/admin/kho/ton-kho`)

```
Tồn kho                    1.087 mã · 6.412 chiếc · 1.284.500.000 ₫         [Tải Excel]
[Tất cả][Sắp hết 14][Hết hàng 3][Tồn âm 1][Tồn lâu 62][Chưa có giá vốn 5]
Danh mục [▾]  Tìm [SKU hoặc tên]  [Lọc]
┌☐┬────────┬───────────────┬─────┬────────────┬──────────────┬────────┬────────┬───────────┬────────┐
│ │ SKU    │ Tên hàng      │ Tồn │ Giá vốn BQ │ Giá trị tồn  │Bán 30ng│ Đủ bán │ Xuất cuối │        │
│☐│ G304-BK│ Chuột G304    │   4 │  617.500 ₫ │  2.470.000 ₫ │     18 │ 6 ngày │ 19/12/2026│Sắp hết │
└─┴────────┴───────────────┴─────┴────────────┴──────────────┴────────┴────────┴───────────┴────────┘
Đã chọn 3 mã: [Tạo phiếu nhập] [Tạo phiếu kiểm kê]
```

- "Đủ bán" = tồn ÷ (số bán 30 ngày ÷ 30), làm tròn xuống; không bán trong 30 ngày thì "—".
- "Tồn lâu": tồn > 0 và không có lần xuất nào trong 90 ngày (và không nhập trong 90 ngày).
- Bấm hàng mở thẻ kho của mã đó (`/admin/bao-cao?tab=the-kho&product=<id>`).
- Chọn nhiều mã → `/admin/kho/phieu/moi?type=purchase&products=1,2,3` (hoặc `type=stocktake`).
- 50 dòng một trang; sắp xếp theo cột trên URL.

#### e. Sổ kho (`/admin/kho/so-kho`)

```
Sổ kho                                                                     [Tải Excel]
Kỳ [Tháng này ▾]  Sản phẩm [gõ tìm]  Lý do [▾]  Chứng từ [số phiếu / mã đơn]  ☐ Hiện dòng đã hủy
┌────────────────┬──────────────┬────────────────────┬──────────┬──────┬──────────┬────────────┬───────┬─────────────┐
│ Thời điểm      │ Chứng từ     │ Sản phẩm           │ Lý do    │  Đổi │ Đơn giá  │ Giá trị đổi│Tồn sau│Giá trị sau  │
│20/12/2026 09:14│ NM-2612-0007 │ G304-BK Chuột G304 │ Nhập mua │  +10 │ 620.000 ₫│+6.200.000 ₫│    14 │ 8.670.000 ₫ │
└────────────────┴──────────────┴────────────────────┴──────────┴──────┴──────────┴────────────┴───────┴─────────────┘
```

- Chỉ đọc. Số phiếu dẫn tới phiếu; mã đơn dẫn tới đơn. Dòng đã hủy gạch ngang, mặc định ẩn.
- Cột "Đổi" có dấu `+`/`−` và màu.

#### f. Nhà cung cấp, Sản phẩm, Đơn hàng (màn hình Payload)

- Nhà cung cấp: thêm khối chỉ đọc "Mua hàng" trong form: mua trong tháng, trong năm, số phiếu, lần nhập gần nhất, 10 phiếu gần đây (dẫn tới phiếu), 5 mặt hàng mua nhiều nhất.
- Sản phẩm: thêm khối "Tồn kho" trong form: tồn, giá vốn bình quân, giá trị tồn, bán 30 ngày, đủ bán, 10 dòng sổ kho gần nhất, nút "Xem thẻ kho".
- Danh sách: ô trạng thái là `StatusBadge`; ô tiền dùng `formatVnd`; ô tồn tô màu theo trạng thái.

#### g. Báo cáo (`/admin/bao-cao`)

```
Báo cáo                                                                    [Tải Excel]
[Nhập – xuất – tồn][Thẻ kho][Lãi gộp][Mua vào (bảng kê)]
Kỳ [Tháng này][Tháng trước][Quý này][Năm nay][Tùy chọn: từ __ đến __]
┌ Tồn đầu kỳ ───┐┌ Nhập ─────────┐┌ Xuất ─────────┐┌ Tồn cuối kỳ ──┐   ← ô tổng theo báo cáo
(bảng như hiện nay: tiêu đề dính, khóa cột SKU + Tên, hàng tổng)
```

- Giữ nguyên 4 báo cáo, số liệu, cảnh báo và file Excel hiện có. Đổi: khung, chọn kỳ nhanh, ô tổng phía trên, Thẻ kho chọn sản phẩm bằng `Combobox` (gõ là ra), Lãi gộp theo ngày/tháng có `BarChart`.
- Nút "Tải Excel" là nút chính của trang.
- Đi xuống chứng từ: SKU ở bảng nhập–xuất–tồn dẫn tới thẻ kho của mã đó cùng kỳ; số chứng từ ở thẻ kho dẫn tới `/admin/kho/so-kho?code=<số chứng từ>`.
- Đang tải: `Skeleton` thay cho màn hình trắng (hiện nay `Suspense fallback={null}`).

#### h. Excel (`/admin/excel`)

```
Nhập / xuất Excel
┌ Sản phẩm ───────────────┐┌ Tồn đầu kỳ ─────────────┐┌ Kiểm kê ────────────────┐
│ Sửa giá, tên, trạng thái││ Số lượng và giá nhập    ││ Số đếm thực tế          │
│ 1 Tải file hiện tại     ││ 1 Tải file mẫu          ││ 1 Tải file mẫu          │
│ 2 Sửa trong Excel       ││ 2 Điền số lượng, giá    ││ 2 Điền số đếm           │
│ 3 [Thả file vào đây]    ││ 3 [Thả file vào đây]    ││ 3 [Thả file vào đây]    │
│   ☐ Tạo mới nếu chưa có ││                         ││                         │
└─────────────────────────┘└─────────────────────────┘└─────────────────────────┘
Kết quả: "Sẽ cập nhật 312 mã, tạo mới 4 mã, 2 dòng lỗi"  [Áp dụng] [Bỏ]
   Dòng 18: Không có danh mục "Chuot"
```

- Ở đây 1–2–3 là trình tự thật nên được đánh số.
- Sản phẩm: tải lên là **xem trước** (không ghi gì), bấm "Áp dụng" mới ghi. Tồn đầu kỳ và Kiểm kê: như hiện nay, chỉ tạo phiếu nháp, xong có nút "Mở phiếu nháp".
- Lỗi theo dòng hiện thành bảng (Dòng, Lỗi), có nút "Chép danh sách lỗi".
- Ghi chú "Cột Tồn chỉ để xem" là một `Notice info` ngắn, không phải đoạn văn dài.

#### i. Tạo đơn nhanh (`/admin/tao-don`) và trang in

- Giữ nguyên hành vi và bố cục một cột; chỉ đặt vào vỏ quản trị, dùng `Button` và token.
- Trang in `/nhanh/in/phieu/:id`, `/nhanh/in/don/:code`: nền trắng, chỉ có nút "In" và tờ A4, không còn header trang khách.

---

## 5. API

### 5.1 Có sẵn, dùng lại nguyên trạng

| Việc | Gọi |
|---|---|
| Tạo / lưu phiếu nháp | `POST /api/inventory-vouchers`, `PATCH /api/inventory-vouchers/:id` (REST của Payload; `draftsOnly` + `voucherBeforeChange` chặn sửa phiếu đã ghi sổ) |
| Xóa phiếu nháp | `DELETE /api/inventory-vouchers/:id` |
| Ghi sổ | `POST /api/inventory-vouchers/:id/post` → `{ code }` hoặc `{ error }` |
| Hủy phiếu | `POST /api/inventory-vouchers/:id/cancel` với `{ reason }` → `{ ok: true }` |
| Chép phiếu | `POST /api/inventory-vouchers/:id/copy` → `{ id }` |
| File mẫu DK/KK | `GET /api/inventory-vouchers/template?type=opening\|stocktake` |
| Nhập DK/KK thành phiếu nháp | `POST /api/inventory-vouchers/import` (form `file`, `type`) → `{ id, lines }` hoặc 400 `{ errors: [{ row, message }] }` |
| Báo cáo xlsx | `GET /api/stock-movements/reports/:name?from=&to=[&product=][&group=]`, `name` = `nhap-xuat-ton` \| `the-kho` \| `lai-gop` \| `bang-ke-mua-vao` |
| Excel sản phẩm | `GET /api/products/export`, `POST /api/products/import` (form `file`, `createMissing`) |
| Thêm nhà cung cấp | `POST /api/suppliers` |
| Tạo đơn nhanh | server action `src/app/(frontend)/nhanh/tao-don/actions.ts` (chuyển chỗ ở T12) |
| Hàm báo cáo | `loadLedger`, `loadSaleLines`, `loadLosses`, `purchaseInvoices` (`src/lib/inventory/reportData.ts`); `stockSummary`, `stockCard`, `grossProfit`, `parsePeriod`, `saleWarnings`, `missingCost` (`src/lib/inventory/reports.ts`) |
| Kiểm phiếu trước khi ghi | `voucherProblems(draft)` (`src/lib/inventory/voucherTypes.ts`, hàm thuần, dùng được ở trình duyệt) |

### 5.2 Hàm dữ liệu mới phía server (`src/lib/staff/`)

```ts
// period.ts — thuần
export type RangeKey = 'today' | '7d' | 'month' | 'last-month' | 'quarter' | 'year' | 'custom'
export type ResolvedRange = { key: RangeKey; from: string; to: string; prevFrom: string; prevTo: string; label: string } // ngày VN YYYY-MM-DD
export function resolveRange(key: unknown, from: unknown, to: unknown, now: Date): ResolvedRange
// key sai → 'month'. 'custom' cần from ≤ to ≤ hôm nay và không quá 366 ngày, sai → 'month'.
// Kỳ trước: cùng số ngày ngay trước `from`; riêng 'month' và 'last-month' là trọn tháng liền trước.

// todo.ts
export type Todo = { newOrders: number; draftVouchers: number; lowStock: number; outOfStock: number; negativeStock: number; costMissing: number; notifyFailed: number }
export async function loadTodo(payload: Payload, now: Date): Promise<Todo>
// lowStock: 0 < stockQty ≤ lowStockThreshold (mặc định 3). outOfStock: stockQty = 0. negativeStock: < 0.
// costMissing: stockQty > 0 và avgCost = 0. notifyFailed: như dashboard hiện tại (7 ngày).

// overview.ts
export type Kpi = { value: number; prev: number; deltaPct: number | null } // prev = 0 → deltaPct null
export type Overview = {
  range: ResolvedRange
  todo: Todo
  revenue: Kpi; grossProfit: Kpi; orders: Kpi
  margin: number | null            // lãi gộp / doanh thu chưa VAT của kỳ
  inventoryValue: number; skuCount: number
  series: { day: string; revenue: number; profit: number }[]   // mỗi ngày trong kỳ, ngày trống = 0; kỳ > 62 ngày gộp theo tháng (day = 'YYYY-MM')
  restock: { id: number; sku: string; name: string; stockQty: number; sold30: number; daysLeft: number | null }[] // tối đa 8, ít ngày đủ bán nhất trước
  topSellers: { id: number; sku: string; name: string; qty: number; revenue: number }[]  // tối đa 8
  stockByCategory: { category: string; value: number }[]       // 6 nhóm lớn nhất + 'Khác'
  activity: { at: string; kind: 'order' | 'voucher'; code: string; text: string; href: string; who: string | null }[] // 10 gần nhất
  lockedThrough: string | null
  grossProfitCostMissing: number
  onboarding: { openingPosted: boolean; hasSupplier: boolean; hasPurchase: boolean; hasStocktake: boolean; hasLock: boolean } | null // null khi cả 5 đã xong
}
export async function loadOverview(payload: Payload, range: ResolvedRange, now: Date): Promise<Overview>
// Doanh thu và số đơn: đơn có status confirmed|shipping|completed, theo confirmedAt (như getDashboardData).
// Lãi gộp: grossProfit(loadSaleLines(...)).total.profit, giống báo cáo.

// stockList.ts
export const SLOW_DAYS = 90
export type StockFilter = 'all' | 'low' | 'out' | 'negative' | 'slow' | 'no-cost'
export type StockSort = 'sku' | 'name' | 'stockQty' | 'stockValue' | 'daysLeft' | 'lastOutAt'
export type StockRow = { id: number; sku: string; name: string; category: string | null; stockQty: number; avgCost: number; stockValue: number; price: number | null; threshold: number; sold30: number; daysLeft: number | null; lastInAt: string | null; lastOutAt: string | null; status: 'ok' | 'low' | 'out' | 'negative'; slow: boolean; costMissing: boolean }
export type StockQuery = { filter: StockFilter; q?: string; categoryId?: number; sort: StockSort; dir: 'asc' | 'desc'; page: number; pageSize: number }
export type StockPage = { rows: StockRow[]; total: number; counts: Record<StockFilter, number>; totals: { skus: number; qty: number; value: number } }
export function stockStatus(qty: number, threshold: number): StockRow['status']            // thuần
export function daysLeft(qty: number, sold30: number): number | null                       // thuần; qty ≤ 0 → 0; sold30 ≤ 0 → null
export function parseStockQuery(sp: Record<string, string | string[] | undefined>): StockQuery // thuần; giá trị lạ → mặc định
export async function loadStockList(payload: Payload, q: StockQuery, now: Date): Promise<StockPage>
// sold30: tổng số lượng dòng sổ lý do sale trừ cancel_restore và customer_return trong 30 ngày, bỏ dòng cancelled.

// ledgerList.ts
export type LedgerListQuery = { from: string; to: string; productId?: number; reason?: string; code?: string; showCancelled: boolean; page: number; pageSize: number }
export type LedgerListRow = { id: number; occurredAt: string; docCode: string; docHref: string | null; productId: number; sku: string; name: string; reason: string; reasonLabel: string; qtyChange: number; unitCost: number | null; valueChange: number | null; qtyAfter: number | null; valueAfter: number | null; cancelled: boolean; user: string | null; note: string | null }
export async function loadLedgerList(payload: Payload, q: LedgerListQuery): Promise<{ rows: LedgerListRow[]; total: number }>
// Sắp theo occurredAt giảm dần rồi id giảm dần. docHref: phiếu → /admin/kho/phieu/:id, đơn → /admin/collections/orders/:id.

// voucherList.ts
export type VoucherQuery = { status: VoucherStatus | 'all'; type?: VoucherType; from?: string; to?: string; supplierId?: number; q?: string; page: number; pageSize: number }
export type VoucherListRow = { id: number; code: string | null; type: VoucherType; status: VoucherStatus; docDate: string; party: string | null; lineCount: number; total: number | null; updatedAt: string }
export function parseVoucherQuery(sp: Record<string, string | string[] | undefined>): VoucherQuery
export async function loadVoucherList(payload: Payload, q: VoucherQuery): Promise<{ rows: VoucherListRow[]; total: number; counts: Record<VoucherStatus | 'all', number> }>
// party: tên nhà cung cấp (NM, TL), mã đơn (KT), lý do cắt 60 ký tự (XH), null (DK, KK). q khớp code, invoiceNo.
// counts tính theo mọi bộ lọc trừ status.

// voucherDoc.ts
export type VoucherDocLine = { productId: number; sku: string; name: string; qty: number | null; unitCost: number | null; vatRate: number | null; note: string | null; stockQty: number; avgCost: number }
export type VoucherDoc = { id: number; code: string | null; type: VoucherType; status: VoucherStatus; docDate: string; supplier: { id: number; name: string } | null; invoiceSymbol: string | null; invoiceNo: string | null; invoiceDate: string | null; sourceVoucher: { id: number; code: string | null } | null; order: { id: number; code: string } | null; reason: string | null; lines: VoucherDocLine[]; amount: number | null; vatAmount: number | null; total: number | null; history: { at: string; who: string | null; what: 'created' | 'posted' | 'cancelled'; note?: string }[]; movements: LedgerListRow[] }
export async function loadVoucherDoc(payload: Payload, id: number): Promise<VoucherDoc | null>

// productIndex.ts
export type ProductIndexItem = { id: number; sku: string; name: string; stockQty: number; avgCost: number; vatRate: number | null; lastCost: number | null; price: number | null }
export async function loadProductIndex(payload: Payload): Promise<ProductIndexItem[]>
// lastCost: đơn giá của dòng sổ purchase gần nhất chưa hủy; không có thì null.

// pasteLines.ts — thuần
export type PastedLine = { productId: number; sku: string; name: string; qty: number; unitCost?: number }
export function parsePastedLines(text: string, type: VoucherType, index: ProductIndexItem[]): { lines: PastedLine[]; errors: { row: number; message: string }[] }
// Mỗi dòng tách bằng tab (hoặc từ 2 dấu cách trở lên): SKU, số lượng, [đơn giá]. Bỏ dòng trống và dòng tiêu đề có chữ "SKU".
// Số kiểu Việt: "1.200.000", "1,200,000", "12". Số lượng phải nguyên (≥ 0 với DK/KK, > 0 với loại khác), tối đa 1.000.000.
// SKU không có, SKU lặp trong lần dán, thiếu đơn giá ở loại cần giá → lỗi kèm số dòng.

// supplierSummary.ts, productStock.ts
export type SupplierSummary = { purchasedMonth: number; purchasedYear: number; voucherCount: number; lastPurchaseAt: string | null; recent: VoucherListRow[]; topProducts: { id: number; sku: string; name: string; qty: number; amount: number }[] }
export async function loadSupplierSummary(payload: Payload, supplierId: number, now: Date): Promise<SupplierSummary | null>
export type ProductStock = { stockQty: number; avgCost: number; stockValue: number; sold30: number; daysLeft: number | null; recent: LedgerListRow[] }
export async function loadProductStock(payload: Payload, productId: number, now: Date): Promise<ProductStock | null>

// search.ts
export type StaffSearch = { vouchers: { id: number; code: string; type: VoucherType; status: VoucherStatus }[]; orders: { id: number; code: string; customerName: string; status: string }[]; suppliers: { id: number; name: string }[] }
export async function staffSearch(payload: Payload, q: string): Promise<StaffSearch> // q cắt 60 ký tự; dưới 2 ký tự → rỗng; mỗi nhóm tối đa 5
```

### 5.3 Endpoint JSON mới

Tất cả: chưa đăng nhập → `401 { error: 'unauthorized' }`; `Cache-Control: no-store`; id sai dạng (`/^\d{1,9}$/`) → `400`; không tìm thấy → `404 { error }`.

| Endpoint | Trả về | Ai gọi |
|---|---|---|
| `GET /api/staff/todo` | `Todo` | Menu trái (huy hiệu) |
| `GET /api/staff/search?q=` | `StaffSearch` | Bảng lệnh Ctrl+K |
| `GET /api/staff/products-index` | `{ items: ProductIndexItem[] }` | Trình soạn phiếu, Ctrl+K, chọn sản phẩm ở Thẻ kho và Sổ kho |
| `GET /api/staff/vouchers/:id/preview` | `VoucherPreview` (dưới) | Hộp thoại xác nhận ghi sổ |
| `GET /api/staff/suppliers/:id/summary` | `SupplierSummary` | Khối "Mua hàng" trong form nhà cung cấp |
| `GET /api/staff/products/:id/stock` | `ProductStock` | Khối "Tồn kho" trong form sản phẩm |
| `GET /api/staff/export/ton-kho?filter=&q=&category=&sort=&dir=` | xlsx, mọi dòng khớp lọc (không phân trang) | Nút "Tải Excel" ở Tồn kho |
| `GET /api/staff/export/so-kho?from=&to=&product=&reason=&code=&cancelled=` | xlsx, tối đa 20.000 dòng; quá thì `413 { error: 'too_large', message }` | Nút "Tải Excel" ở Sổ kho |
| `POST /api/products/import` thêm trường form `dryRun=1` | cùng dạng `{ updated, created, errors, warnings }` + `dryRun: true`, **không ghi gì** | Bước xem trước ở trang Excel |

```ts
export type VoucherPreview = {
  problems: string[]        // voucherProblems + "Ngày chứng từ nằm trong kỳ đã khóa sổ" + "Dòng n: xuất 5, chỉ còn 3" (TL, XH)
  backdated: boolean        // docDate < hôm nay (giờ VN)
  lines: { productId: number; sku: string; name: string; before: number; change: number; after: number; valueChange: number | null }[]
  totals: { products: number; qtyIn: number; qtyOut: number; valueChange: number | null }
}
// Ước tính từ tồn hiện tại: in → +qty; out → −qty; set → qty − before.
// valueChange: qty × unitCost (DK, NM, TL); change × avgCost (XH, KK); null (KT, giá lấy theo đơn gốc lúc ghi sổ).
// Đây là xem trước: quyết định cuối cùng vẫn là endpoint /post.
```

### 5.4 Quy ước chung cho API và view

- Mọi view bắt đầu bằng `const ctx = await staffCtx(props)` (T3): lấy `payload`, `user`, `sp` (searchParams đã chuẩn hóa), `segments`; chưa đăng nhập → `redirect('/admin/login')`.
- Tham số URL không hợp lệ không bao giờ gây lỗi 500: rơi về mặc định và (nếu là ngày) hiện `Notice warn`, như trang báo cáo hiện làm.
- Đọc dữ liệu dùng `overrideAccess: true` chỉ sau khi đã kiểm `user`.
- Truy vấn SQL: theo mẫu `reportData.ts` (dùng `dbOf`, tham số hóa, điều kiện `cancelled IS NOT TRUE`).
- Lỗi hành động trả `{ error: string }` bằng tiếng Việt, nói nguyên nhân và cách sửa; giao diện hiện nguyên văn.
- Không endpoint nào trả `stockQty`, `avgCost`, `stockValue`, `soldCount` cho người chưa đăng nhập.

---

## 6. Ràng buộc chung (áp cho mọi task)

- Không đổi schema CSDL, không thêm migration.
- Không sửa `src/lib/inventory/{valuation,ledger,vouchers,tx}.ts` và `src/hooks/*`. Ngoại lệ duy nhất về hành vi server ngoài `/api/staff/*`: tham số `dryRun` của `POST /api/products/import` (T11).
- Chỉ nền sáng: `admin.theme: 'light'`. Không viết `prefers-color-scheme: dark`.
- Mọi chữ người dùng thấy là tiếng Việt. Nút gọi đúng tên việc nó làm và giữ tên đó suốt luồng ("Ghi sổ" → "Đã ghi sổ NM-…").
- Biểu tượng: `@phosphor-icons/react`, một kiểu nét. Không dùng emoji làm biểu tượng.
- Màu: chỉ qua token. CSS module không chứa mã hex (bài test `tests/unit/tokens.spec.ts` hiện bỏ qua thư mục `admin`; code mới đặt ở `components/staff` nên **được kiểm**).
- Vùng bấm tối thiểu 44×44px khi `(pointer: coarse)`, 32px khi có chuột. Tiêu điểm bàn phím luôn nhìn thấy (viền 2px `--c-info`).
- Ở 390px trang không cuộn ngang; bảng cuộn trong khung của nó.
- Chuyển động theo mục 4.5. Không `transition: all`. Tôn trọng `prefers-reduced-motion`.
- Tương phản chữ ≥ 4.5:1; thêm mọi cặp token mới vào `PAIRS` của `tokens.spec.ts`.
- Không thêm phụ thuộc npm ngoài `@payloadcms/translations@3.96.0`.
- Next 16: đọc `node_modules/next/dist/docs/` trước khi dùng API của Next; dữ liệu phụ thuộc request phải nằm dưới `<Suspense>` (repo bật `cacheComponents`).
- Lệnh kiểm trước khi báo xong một task (chạy trong `web/`): `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test:unit`, `pnpm test:int`, và spec e2e của task với `E2E_PORT` riêng của worktree. Báo cáo kèm đầu ra thật.
- Commit bằng tiếng Việt như lịch sử repo, mỗi task ít nhất một commit. Không push, không gộp nhánh.
- CSDL dev dùng chung: chỉ chạy `pnpm dev` của nhánh này với CSDL đã có schema kho (cái đang chạy ở cổng 3400). Không chạy `pnpm dev` của `main` vào cùng CSDL đó (chế độ push sẽ xóa cột kho).

---

## 7. Điểm rà soát (Review Focus)

Năm tình huống dễ hỏng nhất mà test thông thường hay bỏ sót. Mỗi dòng đã được gắn test vào task ghi trong ngoặc.

1. **Phiếu tồn đầu kỳ 1.100 dòng** mở trong trình soạn: mở được, tìm trong phiếu được, lưu không mất dòng nào (T7).
2. **Người chưa đăng nhập** mở view hoặc gọi `/api/staff/*`: bị chuyển về đăng nhập / nhận 401, không thấy giá vốn (T3 cho view, mỗi task cho endpoint của mình).
3. **Phiếu đã được ghi sổ ở tab khác** rồi bấm "Lưu nháp" ở tab này: có thông báo rõ, dữ liệu đang gõ còn nguyên trên màn hình (T7).
4. **Dán từ Excel với số kiểu Việt và dữ liệu bẩn**: "1.200.000", "1,5", ô trống, SKU có dấu cách đầu cuối, SKU lặp, dòng tiêu đề (T6).
5. **Kỳ báo cáo ở ranh giới**: nửa đêm giờ Việt Nam, tháng trước có số ngày khác, `from > to`, kỳ dài hơn 366 ngày, ngày tương lai (T3).

Ngoài ra người rà soát nhìn thêm: tên sản phẩm rất dài trong bảng và trên điện thoại; kỳ không có dữ liệu; mất mạng khi đang lưu; nhấn "Ghi sổ" hai lần liên tiếp.

---

## 8. Kế hoạch làm

Thứ tự: T0 → T1 → T2 → T3, rồi T4–T14 song song (riêng T7 sau T6), cuối cùng T15 → T16. Bảng chia đợt ở mục 9.

### T0. Nhánh, bản mẫu tĩnh, chép kế hoạch

**Files:**
- Create: `docs/superpowers/plans/2026-12-20-quan-tri-kho-giao-dien.md` (chép file này), `docs/mock/quan-tri.html`

- [x] Tạo nhánh `quan-tri` từ `kho-gia-von` trong worktree mới `P:\ba-qt` (dùng skill `superpowers:using-git-worktrees`). Nối `web/media` bằng junction tới `P:\ba\web\media` như các worktree trước.
- [x] Viết `docs/mock/quan-tri.html`: một file HTML tĩnh, dữ liệu giả hợp lý, 4 màn: Tổng quan, danh sách phiếu, soạn phiếu NM (có con dấu H1 chạy khi bấm "Ghi sổ"), Tồn kho. Dùng đúng token mục 4.2 và menu mục 4.6. Xem được ở 1440px và 390px.
- [x] Chụp ảnh 4 màn ở hai cỡ, tự rà theo mục 4.1 (phần "Tránh") và mục 6.
- [x] Commit. Báo cho chủ đường dẫn file mẫu để duyệt (câu hỏi 1 ở mục 10). T1–T3 không chờ duyệt; T4 trở đi chờ.

### T1. Vỏ quản trị: nền sáng, tiếng Việt, chữ, logo, nhãn

**Files:**
- Create: `src/styles/staff-tokens.css`, `src/components/staff/shell/FontVars.tsx`, `src/components/staff/shell/AdminLogo.tsx`, `src/components/staff/shell/AdminIcon.tsx`
- Modify: `src/payload.config.ts`, `src/app/(payload)/custom.scss`, `src/collections/*.ts` (chỉ `labels`, `label`, `admin.group`, `admin.description`), `src/globals/SiteSettings.ts` (nhãn), `tests/unit/tokens.spec.ts`, `tests/unit/labels.spec.ts` (nếu bài này kiểm nhãn), `package.json`
- Test: `tests/unit/tokens.spec.ts`, `tests/e2e/admin-shell.spec.ts`

**Interfaces:**
- Produces: token mục 4.2 dùng được trong mọi trang `/admin`; biến `--font-sans`, `--font-mono` có ở `/admin`; `FontVars` và 2 component logo đăng ký qua `admin.components`.

- [x] Viết test trước. `tokens.spec.ts`: đọc thêm `staff-tokens.css`; thêm cặp `--c-info` trên `--c-bg`, `--c-canvas`, `--c-info-soft`; `--c-stock` trên `--c-ok-soft`; `--c-preorder` trên `--c-warn-soft`; `--c-sale` trên `--c-danger-soft`; `--c-out` trên `--c-neutral-soft`; `--c-ink` trên cả 5 nền nhạt (7:1). `admin-shell.spec.ts`:

```ts
test('trang đăng nhập sáng màu và tiếng Việt', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/admin/login')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible()
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).not.toBe('rgb(20, 20, 20)')
  await expect(page.getByRole('img', { name: 'Quốc Khánh Computer' })).toBeVisible()
})
test('chữ dùng IBM Plex Sans', async ({ page }) => {
  await page.goto('/admin/login')
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toMatch(/IBM Plex Sans/)
})
```

- [x] Chạy, thấy đỏ.
- [x] `pnpm add @payloadcms/translations@3.96.0`. Trong `payload.config.ts`: `i18n: { supportedLanguages: { vi }, fallbackLanguage: 'vi' }`; `admin.theme: 'light'`; `admin.dateFormat: 'dd/MM/yyyy'`; `admin.meta.titleSuffix: ' · Quốc Khánh Computer'`; `admin.components.graphics: { Logo, Icon }`; `admin.components.providers: ['/components/staff/shell/FontVars#FontVars']`. Xóa mục `beforeDashboard` chỉ ở T4, chưa ở đây.
- [x] `FontVars`: server component nạp IBM Plex Sans/Mono bằng `next/font/google` (cùng cấu hình `src/app/(frontend)/layout.tsx`) và render `<style>` đặt `:root { --font-sans: …; --font-mono: …; --font-body: var(--font-sans), system-ui, sans-serif }` từ `font.style.fontFamily`, rồi trả `children`. Kiểm trong trình duyệt cả hộp thoại và menu thả (chúng gắn vào `body`).
- [x] `AdminLogo`/`AdminIcon`: dùng `src/components/store/LogoMark.tsx` có sẵn + chữ "Quốc Khánh Computer"; `role="img"`, `aria-label`.
- [x] `custom.scss`: nạp `tokens.css` và `staff-tokens.css`; đặt các biến Payload theo token: nền trang `--c-canvas`, bề mặt `--c-bg`, chữ `--c-ink`, viền `--c-border`, ô nhập viền `--c-control`, bo góc theo `--radius-*`, viền tiêu điểm `--c-info`, nút chính của Payload (Lưu) dùng `--c-accent` + `--c-on-accent`. Mục tiêu cỡ chữ: thân 15px, bảng 14px (đọc `app.scss` dòng 1–110 rồi chọn cách đặt). Không ghi đè bằng tên class nội bộ của Payload trừ khi biến không đủ; mỗi chỗ ghi đè class kèm một dòng chú thích lý do.
- [x] Nhãn tiếng Việt: mọi collection có `labels` (Người dùng, Ảnh, Danh mục, Hãng, Sản phẩm, Bài viết, Trang, Nhật ký sửa đổi, Đơn hàng, Yêu cầu tư vấn, Nhật ký truy cập) và `admin.group` theo mục 4.6; mọi trường có `label`. Sản phẩm: Tên, Đường dẫn, SKU, Danh mục, Hãng, Ảnh, Thông số ngắn, Thuộc tính lọc, Bảng thông số, Mô tả, Bảo hành (tháng), Giá bán, Giá gốc, Giá giảm đến hết ngày, Liên hệ báo giá, Nhãn, Là máy bộ, Mốc giá máy bộ (triệu), Tồn kho, Giá vốn bình quân, Giá trị tồn, Thuế suất GTGT (%), Ngưỡng sắp hết, Cho đặt trước, Số ngày hàng về, Đã bán, Trạng thái, Dữ liệu mẫu. Đơn hàng: Mã đơn, Nguồn, Trạng thái, Tên khách, Số điện thoại, Địa chỉ, Ghi chú, Thanh toán, Dòng hàng (Sản phẩm, Tên lúc đặt, Đơn giá, Số lượng, Thuế suất GTGT (%)), Tạm tính, Tổng cộng, Mã vận đơn, Báo đơn (đã báo Zalo / chỉ email / lỗi / đang chờ), Chốt lúc, Hủy lúc. Cài đặt: Tên pháp nhân, Tên thương hiệu, Mã số thuế, Địa chỉ, Hotline, Giờ mở cửa, Link Bộ Công Thương, Số Zalo, Lời chào Zalo, Tên gọi chủ cửa hàng, Tài khoản ngân hàng (Mã ngân hàng, Số tài khoản, Tên tài khoản), Bật trả góp, Email nhận đơn. Collection chưa liệt kê: đặt nhãn theo nghĩa của trường và ghi danh sách vào báo cáo task. **Không đổi `name` của trường** (đổi `name` là đổi schema).
- [x] Chạy test, thấy xanh. Chụp ảnh: đăng nhập, danh sách sản phẩm, form sản phẩm, form đơn hàng, một hộp thoại, một ô ngày, một ô chọn quan hệ. Rà tương phản và chữ còn sót tiếng Anh.
- [x] `pnpm generate:importmap`, `pnpm lint`, `tsc`, unit, int. Commit.

### T2. Bộ thành phần dùng chung

**Files:**
- Create: `src/components/staff/ui/{PageHeader,Button,StatusBadge,VoucherStatus,VoucherTypeChip,DataTable,Tabs,FilterBar,PeriodPicker,Pagination,StatTile,Notice,EmptyState,Dialog,Combobox,BarChart,Skeleton}.tsx`, mỗi cái một `.module.css` cùng tên, `src/components/staff/ui/fmt.ts`, `src/components/staff/ui/index.ts`
- Test: `tests/unit/staffFmt.spec.ts`, `tests/unit/staffUi.spec.tsx`

**Interfaces:**
- Consumes: token của T1; `VoucherType`, `VoucherStatus`, `VOUCHER_TYPES`, `VOUCHER_STATUS_LABEL` (`src/lib/inventory/voucherTypes.ts`); `formatVnd` (`src/lib/domain/money.ts`); `ResolvedRange`, `RangeKey` (khai báo kiểu ở `src/lib/staff/period.ts`; T2 tạo file này chỉ với phần kiểu, T3 viết hàm).
- Produces: đúng các chữ ký ở mục 4.4, export qua `@/components/staff/ui`.

- [x] Viết test trước. `staffFmt.spec.ts`: `signedQty(10) === '+10'`, `signedQty(-3) === '−3'`, `signedQty(0) === '0'`, `money(12400000) === formatVnd(12400000)`, `signedMoney(-6200000)` bắt đầu bằng `−`, `pct(0.1904) === '19,0%'`, `pct(null) === '–'`, `dmy('2026-12-20') === '20/12/2026'`. `staffUi.spec.tsx` (Testing Library): `DataTable` render `caption`, tiêu đề cột số có class căn phải, cột đang sắp có `aria-sort="descending"`, `rows=[]` hiện `empty`; `StatTile` với `delta.pct = -0.04` và `goodWhen: 'up'` có chữ "−4%" và tên truy cập chứa "giảm"; `Tabs` đặt `aria-current="page"` đúng mục; `VoucherStatus status="posted"` có chữ "Đã ghi sổ"; `Combobox` gõ "g304" lọc ra đúng mục, ↓ rồi Enter gọi `onPick`, gõ "chuot" khớp "Chuột" (bỏ dấu); `BarChart` có `<details>` chứa bảng đủ số dòng.
- [x] Chạy, thấy đỏ.
- [x] Viết các thành phần. `Combobox` bỏ dấu bằng hàm có sẵn trong `src/lib/domain/text.ts` hoặc `search.ts` (đọc trước, dùng lại). `Dialog` bọc `<dialog>` gốc như `VoucherActions.tsx` đang làm. `BarChart`: nạp skill `dataviz` trước; cột `a` màu `--c-chart-a`, đường `b` màu `--c-chart-b` nét liền có điểm tròn, `prev` màu `--c-chart-prev`; trục có đơn vị ("triệu ₫"); điểm có `tabindex` và nhãn giá trị khi tiêu điểm/rê chuột.
- [x] CSS theo mục 4.2–4.5 (H2, H4, H5, H6, H7, H8, H11). Không mã hex.
- [x] Chạy test, thấy xanh. (Không làm trang trưng bày thành phần; ảnh chụp thật có ở T4 trở đi.)
- [x] `pnpm lint`, `tsc`, unit. Commit.

### T3. Khung: `staffCtx`, kỳ báo cáo, menu trái, đăng ký view và endpoint

**Files:**
- Create: `src/lib/staff/period.ts` (hoàn thiện), `src/lib/staff/todo.ts`, `src/lib/staff/view.tsx`, `src/admin/views.ts`, `src/admin/endpoints.ts`, `src/components/staff/shell/StaffNav.tsx`, `StaffNav.client.tsx`, `StaffNav.module.css`, `NavBadges.tsx`, `src/components/staff/shell/CommandPalette.tsx` (thân tạm: trả `children`), `src/components/staff/views/{Overview,VoucherList,VoucherDocView,StockList,LedgerList,Reports,Excel,QuickOrderView}.tsx` (thân tạm), `src/endpoints/staff/{todo,search,productsIndex,voucherPreview,supplierSummary,productStock,exportStock,exportLedger}.ts` (trừ `todo.ts`, các file còn lại thân tạm trả 501)
- Modify: `src/payload.config.ts`, `src/app/(payload)/admin/importMap.js` (sinh lại)
- Test: `tests/unit/staffPeriod.spec.ts`, `tests/int/staffTodo.int.spec.ts`, `tests/e2e/admin-shell.spec.ts` (thêm)

**Interfaces:**
- Produces:
  - `resolveRange` (mục 5.2).
  - `staffCtx(props: AdminViewServerProps): Promise<{ payload: Payload; user: User; sp: Record<string, string | undefined>; segments: string[]; now: Date }>` — chuyển hướng `/admin/login` khi không có `user`; `sp` lấy phần tử đầu nếu là mảng.
  - `StaffView({ props, title, children }: { props: AdminViewServerProps; title: string; children: ReactNode })` — bọc `DefaultTemplate` cho view khóa tự đặt; riêng `Overview` (khóa `dashboard`) không bọc.
  - `staffViews` (`src/admin/views.ts`): map khóa → `{ Component, path, exact }` theo bảng mục 3.
  - `staffEndpoints: Endpoint[]` (`src/admin/endpoints.ts`): đường dẫn theo mục 5.3.
  - Mỗi file view tạm export đúng tên component mà task sau sẽ viết: `Overview`, `VoucherList`, `VoucherDocView`, `StockList`, `LedgerList`, `Reports`, `Excel`, `QuickOrderView`.

- [x] Viết test trước. `staffPeriod.spec.ts` (với `now = 2026-12-20T03:00:00Z`, tức 10:00 giờ VN):

```ts
expect(resolveRange('month', undefined, undefined, now)).toMatchObject({ from: '2026-12-01', to: '2026-12-20', prevFrom: '2026-11-01', prevTo: '2026-11-30' })
expect(resolveRange('last-month', undefined, undefined, now)).toMatchObject({ from: '2026-11-01', to: '2026-11-30', prevFrom: '2026-10-01', prevTo: '2026-10-31' })
expect(resolveRange('7d', undefined, undefined, now)).toMatchObject({ from: '2026-12-14', to: '2026-12-20', prevFrom: '2026-12-07', prevTo: '2026-12-13' })
expect(resolveRange('today', undefined, undefined, new Date('2026-12-19T17:30:00Z'))).toMatchObject({ from: '2026-12-20', to: '2026-12-20' }) // 00:30 giờ VN ngày 20
expect(resolveRange('custom', '2026-12-10', '2026-12-05', now).key).toBe('month')   // from > to
expect(resolveRange('custom', '2025-01-01', '2026-12-01', now).key).toBe('month')   // quá 366 ngày
expect(resolveRange('custom', '2026-12-01', '2026-12-25', now).key).toBe('month')   // ngày tương lai
expect(resolveRange('không-có', undefined, undefined, now).key).toBe('month')
expect(resolveRange('quarter', undefined, undefined, now)).toMatchObject({ from: '2026-10-01', to: '2026-12-20' })
```

  `staffTodo.int.spec.ts`: tạo 1 đơn `new`, 1 phiếu nháp, sản phẩm tồn 0 / tồn 2 (ngưỡng 3) / tồn 5 giá vốn 0 → `loadTodo` trả `newOrders 1, draftVouchers 1, outOfStock 1, lowStock 1, costMissing ≥ 1`; `GET /api/staff/todo` không cookie → 401, có đăng nhập → đúng các số đó. `admin-shell.spec.ts` thêm: chưa đăng nhập mở từng URL ở bảng mục 3 → về `/admin/login`; đã đăng nhập: menu có đủ 7 nhóm và các mục mục 4.6, mục "Phiếu kho" có `aria-current="page"` khi ở `/admin/kho/phieu`, huy hiệu "Phiếu kho" hiện số phiếu nháp; ở 390px mở menu bằng nút và bấm một mục thì menu đóng.
- [x] Chạy, thấy đỏ.
- [x] Viết `period.ts`, `todo.ts`, `view.tsx`. Trước khi viết `StaffView`, đọc `node_modules/@payloadcms/next/dist/views/Root/{getRouteData,isPathMatchingRoute}.js` để chắc cách khớp đường dẫn (`/kho/phieu` phải `exact`, `/kho/phieu/:id` nhận cả `moi`) và `templateType`.
- [x] Viết `StaffNav` theo mục 4.6: đọc `node_modules/@payloadcms/next/dist/elements/Nav/index.js` và `index.client.js`, dựng lại khung đó với danh sách mục cố định của ta; giữ `beforeNav`/`afterNav`, nút đăng xuất, hành vi đóng mở. `NavBadges` (client) gọi `/api/staff/todo`.
- [x] `payload.config.ts`: `admin.components.Nav`, `admin.components.views: staffViews`, thêm `CommandPalette` vào `providers`, `endpoints: staffEndpoints`, gỡ `beforeDashboard` (từ đây tới T4 trang `/admin` hiện thân tạm "Đang xây dựng"; `DashboardBlocks.tsx` và `src/lib/admin/dashboard.ts` còn nguyên tới T16). `pnpm generate:importmap`.
- [x] Chạy test, thấy xanh. Chụp ảnh menu ở 1440px và 390px.
- [x] `pnpm lint`, `tsc`, unit, int, e2e `admin-shell`. Commit.

### T4. Tổng quan

**Files:**
- Create: `src/lib/staff/overview.ts`, `src/components/staff/views/Overview.module.css`, `src/components/staff/views/overview/{TodoStrip,Onboarding,ActivityFeed,HBarList}.tsx`
- Modify: `src/components/staff/views/Overview.tsx` (T3 đã gỡ `beforeDashboard` và đăng ký view `dashboard`; T4 không sửa `payload.config.ts`)
- Test: `tests/int/staffOverview.int.spec.ts`, `tests/e2e/tong-quan.spec.ts`

**Interfaces:**
- Consumes: `staffCtx`, `resolveRange`, `loadTodo`, bộ `ui`, `loadSaleLines`, `grossProfit`.
- Produces: `loadOverview` (mục 5.2).

- [x] Test int trước: dựng dữ liệu bằng `tests/helpers/inventory.ts` (nhập mua, chốt 2 đơn hôm nay, 1 đơn tháng trước) rồi khẳng định: `revenue.value` = tổng `total` hai đơn; `revenue.prev` = đơn tháng trước khi `range = month`; `grossProfit.value` bằng `grossProfit(...).total.profit` của cùng kỳ (so với báo cáo, không tự tính lại); `series` có đúng một phần tử cho mỗi ngày của kỳ và tổng `revenue` của `series` = `revenue.value`; `inventoryValue` = tổng `stockValue`; `restock` chỉ chứa mã có `stockQty ≤ threshold`, sắp theo `daysLeft` tăng (null xếp cuối); `onboarding.openingPosted` là `false` khi chưa có phiếu DK đã ghi sổ; `deltaPct` là `null` khi `prev = 0`.
- [x] Test e2e: đăng nhập, `/admin` có tiêu đề "Tổng quan"; khối "Việc hôm nay" có câu chứa "phiếu kho nháp" dẫn tới `/admin/kho/phieu?status=draft`; bấm "7 ngày" → URL có `range=7d` và nút đó `aria-pressed="true"`; biểu đồ có `<details>` "Xem dạng bảng"; ở 390px `document.documentElement.scrollWidth <= clientWidth`; `AxeBuilder` không có vi phạm `serious`/`critical`.
- [x] Chạy, thấy đỏ. Viết `overview.ts` (dùng lại truy vấn của `src/lib/admin/dashboard.ts`, không chép logic lãi gộp) rồi view theo mục 4.7a.
- [x] Chạy test, thấy xanh. Chụp ảnh 1440px và 390px, so với bản mẫu T0. Commit.

### T5. Danh sách phiếu kho

**Files:**
- Create: `src/lib/staff/voucherList.ts`, `src/components/staff/views/voucher/NewVoucherMenu.tsx`, `src/components/staff/views/VoucherList.module.css`
- Modify: `src/components/staff/views/VoucherList.tsx`
- Test: `tests/unit/voucherQuery.spec.ts`, `tests/int/staffVoucherList.int.spec.ts`, `tests/e2e/phieu-kho-list.spec.ts`

**Interfaces:**
- Consumes: `staffCtx`, bộ `ui`.
- Produces: `parseVoucherQuery`, `loadVoucherList` (mục 5.2). Liên kết ra: `/admin/kho/phieu/:id`, `/admin/kho/phieu/moi?type=<VoucherType>`, `/admin/excel`.

- [x] Test unit: `parseVoucherQuery({ status: 'xyz', page: '-3', type: 'purchase' })` → `{ status: 'all', page: 1, type: 'purchase', pageSize: 25 }`; `q` cắt 60 ký tự; ngày sai bị bỏ.
- [x] Test int: 3 phiếu (NM nháp, NM đã ghi sổ của nhà cung cấp A, XH đã hủy) → `counts = { all: 3, draft: 1, posted: 1, cancelled: 1 }`; lọc `type: 'purchase'` thì `counts.all = 2`; `party` của NM là tên nhà cung cấp; `q` = số hóa đơn tìm ra phiếu; `lineCount` đúng; phân trang `total` đúng.
- [x] Test e2e: tab "Nháp" hiện đúng số và lọc bảng; bấm hàng mở `/admin/kho/phieu/<id>`; "Tạo phiếu" → "Nhập mua" tới `/admin/kho/phieu/moi?type=purchase`; danh sách rỗng hiện trạng thái trống có nút "Nhập tồn đầu kỳ từ Excel"; 390px không cuộn ngang trang.
- [x] Đỏ → viết → xanh → ảnh chụp → commit.

### T6. Dữ liệu cho trình soạn phiếu

**Files:**
- Create: `src/lib/staff/{voucherDoc,productIndex,pasteLines,voucherPreview}.ts`
- Modify: `src/endpoints/staff/{productsIndex,voucherPreview}.ts`
- Test: `tests/unit/pasteLines.spec.ts`, `tests/int/staffVoucherDoc.int.spec.ts`

**Interfaces:**
- Consumes: `readLockedDay(req)` (`src/lib/inventory/ledger.ts`, chỉ đọc), `voucherProblems`, `vnDay`.
- Produces: `loadVoucherDoc`, `loadProductIndex`, `parsePastedLines`, `previewVoucher(req: PayloadRequest, id: number): Promise<VoucherPreview | null>` (kiểu `VoucherPreview` export từ `voucherPreview.ts`, mục 5.3), hai endpoint tương ứng (mục 5.2, 5.3).

- [x] Test unit `pasteLines.spec.ts` (index có `G304-BK`, `K120`):

```ts
const r = parsePastedLines('SKU\tSL\tĐơn giá\n G304-BK \t10\t620.000\nK120\t2\t1,200,000\n\nXYZ\t1\t5\nK120\t3\t9\nG304-BK\t1,5\t1', 'purchase', index)
expect(r.lines).toEqual([
  { productId: 1, sku: 'G304-BK', name: expect.any(String), qty: 10, unitCost: 620000 },
  { productId: 2, sku: 'K120', name: expect.any(String), qty: 2, unitCost: 1200000 },
])
expect(r.errors).toEqual([
  { row: 5, message: 'Không tìm thấy SKU XYZ' },
  { row: 6, message: 'SKU K120 lặp ở dòng 3' },
  { row: 7, message: 'Số lượng phải là số nguyên lớn hơn 0' },
])
expect(parsePastedLines('G304-BK\t0', 'stocktake', index).lines[0].qty).toBe(0)      // KK nhận số 0
expect(parsePastedLines('G304-BK\t5', 'purchase', index).errors[0].message).toBe('Thiếu đơn giá') // loại cần giá
expect(parsePastedLines('G304-BK\t99999999', 'write_off', index).errors[0].message).toBe('Số lượng tối đa 1.000.000')
```

- [x] Test int: `loadVoucherDoc` của phiếu NM trả `supplier.name`, từng dòng có `sku`, `stockQty`, `avgCost`; phiếu đã ghi sổ có `history` gồm `created` và `posted`, `movements` đủ số dòng; id không có → `null`. `GET /api/staff/products-index`: 401 khi chưa đăng nhập; `lastCost` = đơn giá phiếu NM gần nhất chưa hủy, `null` khi chưa nhập lần nào. `GET /api/staff/vouchers/:id/preview`: XH 5 chiếc khi tồn 3 → `problems` chứa "Dòng 1: xuất 5, chỉ còn 3"; KK đếm 7 khi tồn 10 → `lines[0]` = `{ before: 10, change: -3, after: 7 }`; phiếu ngày hôm qua → `backdated: true`; ngày ≤ `lockedThrough` → `problems` có câu khóa sổ; id `abc` → 400; id lạ → 404.
- [x] Đỏ → viết → xanh → commit.

### T7. Trình soạn và xem phiếu kho

**Files:**
- Create: `src/components/staff/views/voucher/{VoucherEditor,VoucherHeaderFields,LineGrid,LineRow,AddLineBox,PasteDialog,PostDialog,CancelDialog,TotalsPanel,VoucherReadonly,Stamp}.tsx`, `VoucherEditor.module.css`, `src/components/staff/views/voucher/editorState.ts`
- Modify: `src/components/staff/views/VoucherDocView.tsx`, `src/collections/InventoryVouchers.ts` (chỉ thêm `admin.hidden: true`; **giữ** trường `actions` và `VoucherActions.tsx` tới T16 làm đường lui)
- Test: `tests/unit/editorState.spec.ts`, `tests/e2e/phieu-kho-editor.spec.ts`

**Interfaces:**
- Consumes: T6 (`VoucherDoc`, `ProductIndexItem`, `parsePastedLines`, endpoint preview và products-index), `voucherProblems`, REST/endpoint có sẵn (mục 5.1), bộ `ui`.
- Produces: `editorState.ts` thuần:

```ts
export type EditorLine = { key: string; productId: number; sku: string; name: string; stockQty: number; avgCost: number; qty: number | null; unitCost: number | null; vatRate: number | null; note: string }
export type EditorState = { type: VoucherType; docDate: string; supplierId: number | null; invoiceSymbol: string; invoiceNo: string; invoiceDate: string; sourceVoucherId: number | null; orderId: number | null; reason: string; lines: EditorLine[]; dirty: boolean }
export function addProduct(s: EditorState, p: ProductIndexItem): { state: EditorState; focusKey: string } // mã đã có: qty + 1, không thêm dòng
export function lineTotal(type: VoucherType, l: EditorLine): number | null
export function totals(s: EditorState, defaultVat: number): { amount: number; vatAmount: number; total: number } // chỉ để xem
export function toPayload(s: EditorState): Record<string, unknown> // thân PATCH/POST cho REST
export function stocktakeDiff(l: EditorLine): { diff: number; value: number; label: 'Thừa' | 'Thiếu' | 'Khớp' } // gọi khi qty đã có số
export function uncounted(s: EditorState, index: ProductIndexItem[]): ProductIndexItem[] // KK: mã stockQty ≠ 0 chưa có trên phiếu, theo SKU
export function canSave(s: EditorState): { ok: boolean; reason?: string } // ít nhất 1 dòng, mọi dòng có qty là số
export function postWarnings(s: EditorState, index: ProductIndexItem[]): string[] // KK: "Còn n mã có tồn chưa đếm. Các mã này giữ nguyên tồn."
```

- [x] Test unit: `addProduct` hai lần cùng mã → 1 dòng `qty 2`, `focusKey` là dòng đó; mã mới ở phiếu NM lấy `unitCost = lastCost`, `vatRate = p.vatRate`; `lineTotal('purchase', { qty: 10, unitCost: 620000 }) === 6200000`; `lineTotal('write_off', …) === null`; `stocktakeDiff({ stockQty: 10, qty: 7, avgCost: 1000 })` = `{ diff: -3, value: -3000, label: 'Thiếu' }`; `uncounted` với index có 3 mã còn tồn và 1 mã tồn 0, phiếu đã có 1 trong 3 mã → trả đúng 2 mã còn lại; `postWarnings` của phiếu đó chứa "Còn 2 mã có tồn chưa đếm"; `canSave` với 0 dòng → `{ ok: false, reason: 'Phiếu chưa có dòng nào' }`, với một dòng `qty null` → `ok: false`; `toPayload` không chứa `status`, `code`, `amount`, `total`; `dirty` thành `true` sau mọi thay đổi.
- [x] Test e2e (`phieu-kho-editor.spec.ts`), sản phẩm thử tạo ở trạng thái nháp như `kho.spec.ts`:
  - Nhập mua bằng bàn phím: `/admin/kho/phieu/moi?type=purchase`, chọn nhà cung cấp, gõ SKU + Enter, gõ 10 + Enter, gõ 620000 + Enter → con trỏ quay lại ô thêm; "Thành tiền" hiện `6.200.000 ₫`; "Lưu nháp" → URL thành `/admin/kho/phieu/<id>`; "Ghi sổ" → hộp thoại có câu "Tồn tăng 10 chiếc" → xác nhận → thấy "Đã ghi sổ", số phiếu khớp `/^NM-\d{4}-\d{4}$/`, tồn sản phẩm qua `/api/products/<id>` tăng 10.
  - Hủy: "Hủy phiếu" không nhập lý do → báo "Cần lý do hủy phiếu"; nhập lý do → trạng thái "Đã hủy", tồn trở về số cũ.
  - Chép: "Chép thành phiếu mới" → mở phiếu nháp mới có cùng dòng.
  - Dán: dán 3 dòng (1 sai SKU) → xem trước ghi "Thêm 2 dòng, 1 dòng lỗi" → thêm → lưới có 2 dòng.
  - Kiểm kê: phiếu `stocktake` với mã tồn 10, nhập 7 → cột chênh lệch hiện "−3" và "Thiếu"; tab "Thiếu" đếm 1; tab "Chưa đếm" liệt kê mã còn tồn chưa có trên phiếu, gõ số đếm cho một mã thì mã đó chuyển sang tab "Tất cả" thành dòng phiếu; hộp thoại ghi sổ có câu "Còn … mã có tồn chưa đếm".
  - Chưa có dòng nào: nút "Lưu nháp" mờ và có chú thích "Phiếu chưa có dòng nào".
  - Phím tắt: Ctrl+S lưu nháp (không mở hộp lưu trang của trình duyệt); F3 đưa tiêu điểm về ô "Thêm sản phẩm".
  - Review Focus 1: tạo phiếu DK 1.100 dòng qua Local API, mở trang → hiện "1.100 dòng", trang 1 có 100 dòng, tìm trong phiếu ra đúng SKU; sửa một số lượng, "Lưu nháp", gọi `/api/inventory-vouchers/<id>?depth=0` → `lines.length === 1100`.
  - Review Focus 3: mở phiếu nháp ở hai trang; trang A ghi sổ; trang B sửa số lượng rồi "Lưu nháp" → thấy "Phiếu này đã được ghi sổ ở nơi khác", ô số lượng vẫn giữ số vừa gõ.
  - Bấm "Ghi sổ" trong hộp thoại hai lần nhanh → chỉ có một yêu cầu `/post` (đếm bằng `page.on('request')`).
  - 390px: không cuộn ngang trang; thanh đáy có "Lưu nháp" và "Ghi sổ".
  - `AxeBuilder`: không vi phạm `serious`/`critical`.
- [x] Đỏ. Viết theo mục 4.7c. Trước khi viết, đọc `src/hooks/voucherGuards.ts` để biết server tự điền gì khi lưu và từ chối gì; không lặp lại kiểm tra của server ngoài `voucherProblems`.
- [x] Hiệu ứng H1, H3, H5, H6 theo mục 4.5.
- [x] Xanh. Ảnh chụp: NM nháp, NM đã ghi sổ, KK có lệch, hộp thoại ghi sổ, 390px. Commit.

### T8. Tồn kho

**Files:**
- Create: `src/lib/staff/stockList.ts`, `src/lib/excel/stockSheet.ts`, `src/components/staff/views/stock/{SelectBar}.tsx`, `src/components/staff/views/StockList.module.css`
- Modify: `src/components/staff/views/StockList.tsx`, `src/endpoints/staff/exportStock.ts`
- Test: `tests/unit/stockList.spec.ts`, `tests/int/staffStockList.int.spec.ts`, `tests/e2e/ton-kho.spec.ts`

**Interfaces:**
- Produces: mọi thứ của `stockList.ts` ở mục 5.2; `stockWorkbook(company: string, rows: StockRow[], asOf: string): ExcelJS.Workbook` (dùng `buildSheet` của `src/lib/excel/reportSheets.ts`); endpoint `export/ton-kho`.

- [x] Test unit: `stockStatus(0, 3) === 'out'`, `(-1, 3) === 'negative'`, `(3, 3) === 'low'`, `(4, 3) === 'ok'`; `daysLeft(4, 18) === 6`, `daysLeft(5, 0) === null`, `daysLeft(0, 9) === 0`; `parseStockQuery({ filter: 'x', sort: 'drop table', page: '0' })` → mặc định `all`, `sku`, `asc`, trang 1, 50 dòng.
- [x] Test int: dựng 5 mã (đủ hàng; sắp hết; hết; tồn có giá vốn 0; tồn > 0 và lần xuất cuối 120 ngày trước) → `counts` đúng từng bộ lọc; `sold30` bằng số bán trừ số hoàn; `filter: 'slow'` chỉ ra mã thứ 5; `totals.value` = tổng `stockValue`; `q` khớp cả SKU và tên; sắp theo `stockValue desc` đúng thứ tự. Endpoint xuất: 401 khi chưa đăng nhập; file có đúng số dòng khớp lọc và cột "Giá trị tồn" là số.
- [x] Test e2e: tab "Sắp hết" lọc đúng; chọn 2 mã → "Tạo phiếu nhập" tới `/admin/kho/phieu/moi?type=purchase&products=…`; bấm hàng tới thẻ kho; "Tải Excel" tải được file `.xlsx`; 390px không cuộn ngang trang.
- [x] Đỏ → viết → xanh → ảnh → commit.

### T9. Sổ kho

**Files:**
- Create: `src/lib/staff/ledgerList.ts`, `src/lib/excel/ledgerSheet.ts`, `src/components/staff/views/LedgerList.module.css`
- Modify: `src/components/staff/views/LedgerList.tsx`, `src/endpoints/staff/exportLedger.ts`, `src/collections/StockMovements.ts` (chỉ thêm `admin.hidden: true`)
- Test: `tests/int/staffLedgerList.int.spec.ts`, `tests/e2e/so-kho.spec.ts`

**Interfaces:**
- Produces: `loadLedgerList` (mục 5.2), `ledgerWorkbook(company, from, to, rows)`, endpoint `export/so-kho`.

- [x] Test int: sau chuỗi nhập mua → bán → hủy phiếu: mặc định không có dòng `cancelled`; `showCancelled: true` có cả dòng gốc và dòng đảo; lọc `productId`, `reason: 'purchase'`, `code` (số phiếu và mã đơn) đúng; `docHref` của dòng phiếu là `/admin/kho/phieu/<id>`, của dòng bán là `/admin/collections/orders/<id>`; thứ tự mới nhất trước; `qtyAfter` của dòng mới nhất = `stockQty` sản phẩm. Xuất quá 20.000 dòng → 413 (giả lập bằng cách hạ ngưỡng qua tham số hàm trong test).
- [x] Test e2e: lọc theo sản phẩm bằng ô gõ tìm; bấm số phiếu mở phiếu; cột "Đổi" có `+`/`−`; bật "Hiện dòng đã hủy" thì dòng hủy có gạch ngang; 390px.
- [x] Đỏ → viết → xanh → ảnh → commit.

### T10. Báo cáo

**Files:**
- Create: `src/components/staff/views/reports/{NxtTable,StockCardTable,ProfitTable,InvoiceTable,ReportTotals,ProductPicker}.tsx`, `src/components/staff/views/Reports.module.css`
- Modify: `src/components/staff/views/Reports.tsx`, `src/app/(frontend)/nhanh/bao-cao/page.tsx` (thành trang chuyển hướng giữ query)
- Delete: `src/app/(frontend)/nhanh/bao-cao/{ProfitTables,ReportFilters}.tsx`, `ReportPage.module.css`
- Test: `tests/e2e/bao-cao.spec.ts` (sửa URL, thêm ca)

**Interfaces:**
- Consumes: hàm báo cáo có sẵn (mục 5.1), `resolveRange`, `PeriodPicker`, `DataTable`, `BarChart`, `Combobox`, endpoint products-index.
- Produces: `/admin/bao-cao?tab=nxt|the-kho|lai-gop|mua-vao&range=&from=&to=&product=&group=`.

- [x] Sửa `bao-cao.spec.ts` trước: mọi `goto('/nhanh/bao-cao…')` thành `/admin/bao-cao…`; thêm: `/nhanh/bao-cao?tab=lai-gop&from=2026-12-01&to=2026-12-20` chuyển tới `/admin/bao-cao` với đúng các tham số đó; bấm "Tháng trước" đổi kỳ; tab Thẻ kho gõ SKU trong ô chọn và Enter → hiện thẻ kho của mã; Lãi gộp theo ngày có biểu đồ và `<details>` bảng; liên kết "Tải Excel" trỏ đúng `/api/stock-movements/reports/<name>` với `from`, `to` của kỳ đang xem; bấm SKU ở bảng nhập–xuất–tồn mở tab Thẻ kho của mã đó với cùng `from`, `to`; bấm số chứng từ ở thẻ kho tới `/admin/kho/so-kho?code=…`; không còn header trang khách (`page.locator('header').filter({ hasText: 'Giỏ hàng' })` đếm 0).
- [x] Đỏ. Chuyển 4 bảng sang `DataTable`, giữ nguyên cột, hàng tổng, cảnh báo và chữ. Ô tổng phía trên: NXT (tồn đầu, nhập, xuất, tồn cuối theo giá trị); Lãi gộp (doanh thu chưa VAT, giá vốn, lãi gộp, tỷ suất, lãi gộp sau hao hụt); Mua vào (giá trị chưa thuế, thuế GTGT, số hóa đơn); Thẻ kho (tồn đầu, nhập, xuất, tồn cuối theo số lượng).
- [x] `Suspense` có `Skeleton` làm fallback.
- [x] Xanh → ảnh 4 tab → commit.

### T11. Excel

**Files:**
- Create: `src/components/staff/views/excel/{ExcelCard,DropZone,ResultPanel}.tsx`, `src/components/staff/views/Excel.module.css`
- Modify: `src/components/staff/views/Excel.tsx`, `src/endpoints/excel.ts` (tham số `dryRun`), `src/app/(frontend)/nhanh/excel/page.tsx` (chuyển hướng)
- Delete: `src/app/(frontend)/nhanh/excel/ExcelPanel.tsx`
- Test: `tests/int/excel.int.spec.ts` (thêm), `tests/e2e/excel.spec.ts`

**Interfaces:**
- Produces: `POST /api/products/import` nhận `dryRun` (`'1' | 'true' | 'on'`): chạy đủ phần đọc và kiểm, bỏ qua mọi `payload.update`/`payload.create` và `revalidateAfterCommit`, trả thêm `dryRun: true`.

- [x] Test int trước: nhập file có 1 dòng cập nhật giá, 1 dòng tạo mới, 1 dòng sai danh mục với `dryRun=1` → `{ updated: 1, created: 1, errors: [{ row, message }], dryRun: true }` và giá sản phẩm trong CSDL **không đổi**, sản phẩm mới **không tồn tại**; gửi lại không có `dryRun` → giá đổi, sản phẩm mới có.
- [x] Test e2e: thả file vào thẻ "Sản phẩm" → thấy "Sẽ cập nhật 1 mã, tạo mới 0 mã" và nút "Áp dụng"; trước khi bấm, giá qua API chưa đổi; bấm → "Đã cập nhật 1 mã"; thẻ "Kiểm kê": tải file mẫu, tải lên file hợp lệ → có nút "Mở phiếu nháp" dẫn tới `/admin/kho/phieu/<id>`; file sai → bảng lỗi có cột "Dòng"; chọn file bằng bàn phím được (ô `input[type=file]` vẫn có trong DOM, có nhãn); `/nhanh/excel` chuyển tới `/admin/excel`.
- [x] Đỏ → viết (mục 4.7h, H10) → xanh → ảnh → commit.

### T12. Tạo đơn nhanh trong vỏ quản trị

**Files:**
- Create: `src/components/staff/views/quickOrder/{QuickOrder.tsx,QuickOrder.module.css,actions.ts}` (chuyển từ `src/app/(frontend)/nhanh/tao-don/`)
- Modify: `src/components/staff/views/QuickOrderView.tsx`, `src/app/(frontend)/nhanh/tao-don/page.tsx` (chuyển hướng), `tests/e2e/staff.spec.ts`
- Delete: `src/app/(frontend)/nhanh/tao-don/{QuickOrder.tsx,QuickOrder.module.css,actions.ts}`

- [x] Sửa `staff.spec.ts` trước: URL thành `/admin/tao-don`; ca "khách vãng lai bị chuyển hướng" giữ cho cả URL cũ lẫn mới; ca điện thoại 390px giữ nguyên các khẳng định về đơn và tồn; thêm: `/nhanh/tao-don` chuyển tới `/admin/tao-don`.
- [x] Đỏ → chuyển file, giữ nguyên hành vi, thay nút bằng `Button` → xanh → ảnh 390px → commit.

### T13. Nhà cung cấp, Sản phẩm, Đơn hàng trong Payload

**Files:**
- Create: `src/lib/staff/{supplierSummary,productStock}.ts`, `src/components/staff/fields/{SupplierSummaryField,ProductStockField}.tsx`, `src/components/staff/cells/{StatusCell,MoneyCell,StockCell}.tsx`, `src/components/staff/fields/fields.module.css`
- Modify: `src/endpoints/staff/{supplierSummary,productStock}.ts`, `src/collections/{Suppliers,Products,Orders}.ts` (thêm trường `ui` và `admin.components.Cell`), `src/app/(payload)/admin/importMap.js` (sinh lại; task duy nhất ở đợt 2 được chạy `generate:importmap`, làm ở bước cuối sau khi rebase lên nhánh tích hợp)
- Test: `tests/int/staffSummaries.int.spec.ts`, `tests/e2e/nha-cung-cap.spec.ts`

- [x] Test int: nhà cung cấp có 2 phiếu NM đã ghi sổ (tháng này 5 triệu, tháng trước 3 triệu) và 1 phiếu nháp → `purchasedMonth 5_000_000`, `purchasedYear 8_000_000`, `voucherCount 2`, `recent` không có phiếu nháp, `topProducts[0]` là mã mua nhiều nhất; nhà cung cấp lạ → `null` → endpoint 404; 401 khi chưa đăng nhập. `loadProductStock`: `sold30`, `daysLeft`, `recent` 10 dòng mới nhất.
- [x] Test e2e: form nhà cung cấp có khối "Mua hàng" với số phiếu và liên kết tới phiếu; form sản phẩm có khối "Tồn kho" và nút "Xem thẻ kho" tới `/admin/bao-cao?tab=the-kho&product=<id>`; danh sách đơn hàng: ô trạng thái là huy hiệu có chữ tiếng Việt; danh sách sản phẩm: mã hết hàng có chữ "Hết hàng" (không chỉ màu).
- [x] Đỏ → viết → `pnpm generate:importmap` → xanh → ảnh → commit.

### T14. Bảng lệnh Ctrl+K và tìm toàn cục

**Files:**
- Create: `src/lib/staff/search.ts`, `src/components/staff/shell/CommandPalette.module.css`, `src/components/staff/shell/commands.ts`
- Modify: `src/components/staff/shell/CommandPalette.tsx`, `src/endpoints/staff/search.ts`
- Test: `tests/int/staffSearch.int.spec.ts`, `tests/e2e/command-palette.spec.ts`

**Interfaces:**
- Produces: `staffSearch` + endpoint; `commands: { id: string; label: string; href: string; keywords: string }[]` (đi tới từng màn hình, "Tạo phiếu nhập mua", "Tạo phiếu kiểm kê", "Tạo đơn nhanh", "Tải Excel sản phẩm").

- [x] Test int: `staffSearch('NM-26')` ra phiếu; theo mã đơn và số điện thoại ra đơn; theo tên ra nhà cung cấp; 1 ký tự → rỗng; chuỗi 500 ký tự không lỗi; 401 khi chưa đăng nhập.
- [x] Test e2e: Ctrl+K mở hộp tìm, tiêu điểm ở ô nhập; gõ SKU → mục sản phẩm, Enter tới `/admin/kho/ton-kho?q=<sku>`; gõ "nhập mua" → lệnh "Tạo phiếu nhập mua", Enter tới trang tạo; Esc đóng và trả tiêu điểm về chỗ cũ; ô tìm ở menu trái mở cùng hộp này; đang gõ trong ô nhập của phiếu thì Ctrl+K vẫn mở, còn phím `/` thì không cướp.
- [x] Đỏ → viết (mở tức thì, không hoạt ảnh; `role="dialog"`, danh sách `role="listbox"`; sản phẩm tìm tại chỗ bằng products-index, nạp lần đầu khi mở) → xanh → commit.

### T15. Trang in ra khỏi khung trang khách

**Files:**
- Create: `src/app/(print)/layout.tsx`, `src/app/(print)/nhanh/in/phieu/[id]/page.tsx`, `src/app/(print)/nhanh/in/don/[code]/page.tsx`
- Delete: `src/app/(frontend)/nhanh/in/**`, `src/app/(frontend)/nhanh/layout.tsx` (khi `nhanh/` chỉ còn 3 trang chuyển hướng)
- Test: `tests/e2e/in-phieu.spec.ts` (thêm)

- [x] Thêm ca e2e trước: mở `/nhanh/in/phieu/<id>` → không có header, footer, thanh đáy của trang khách; có nút "In"; nội dung tờ phiếu như cũ (các khẳng định hiện có giữ nguyên).
- [x] Đỏ → tạo layout gốc tối giản (`<html lang="vi">`, font Plex, `tokens.css`, không khung) → chuyển 2 trang → thử bỏ `export const instant = false` và chạy `pnpm build`; build lỗi thì giữ lại và ghi lý do → xanh → commit.

### T16. Dọn và kiểm toàn bộ

**Files:**
- Delete: `src/components/admin/{DashboardBlocks.tsx,DashboardBlocks.module.css,VoucherActions.tsx}`, `src/lib/admin/dashboard.ts` (sau khi chắc `overview.ts` không còn import), trường `actions` trong `src/collections/InventoryVouchers.ts`
- Modify: `tests/e2e/{kho,in-phieu}.spec.ts` (URL `/admin/collections/inventory-vouchers/…` → `/admin/kho/phieu/…`, thao tác qua trình soạn mới), `tests/int/dashboard.int.spec.ts` (chuyển sang `loadOverview` hoặc xóa nếu `staffOverview.int.spec.ts` đã phủ), `docs/deploy.md` (URL mới, ghi chú "không có migration"), `docs/spec.md` (mục màn hình quản trị), `src/app/(payload)/admin/importMap.js` (sinh lại)
- Test: toàn bộ

- [x] Tìm mọi chỗ còn trỏ URL cũ: `grep -rn "nhanh/bao-cao\|nhanh/excel\|nhanh/tao-don\|collections/inventory-vouchers\|collections/stock-movements" src tests docs` → chỉ còn 3 trang chuyển hướng và tài liệu lịch sử.
- [x] Rà hiệu ứng: mỗi mã H1–H12 có ở đúng chỗ; bật "giảm chuyển động" trong DevTools và xem lại; không còn `transition: all` (`grep -rn "transition: all" src/components/staff`).
- [x] Rà truy cập: chạy `AxeBuilder` trên 8 màn hình; đi hết luồng nhập mua chỉ bằng bàn phím.
- [x] Rà điện thoại: 8 màn hình ở 390px, không cuộn ngang trang.
- [x] `pnpm generate:importmap`, `pnpm verify:code` (unit, int, check:migrations, e2e bản production, perf). Trang khách không được chậm đi: so LCP trang chủ với số trong `docs/superpowers/ledger-kho-gia-von.md`.
- [x] Nhờ một agent rà soát độc lập toàn nhánh (skill `superpowers:requesting-code-review`), xử lý điểm Quan trọng, ghi điểm để sau vào `docs/superpowers/ledger-quan-tri.md`.
- [x] Commit. Báo cáo cho chủ: ảnh 8 màn hình (1440px và 390px), kết quả test, danh sách điểm để sau.

---

## 9. Giao việc cho sub agent

| Đợt | Task | Chạy thế nào | Phụ thuộc | Ghi chú |
|---|---|---|---|---|
| 0 | T0 | 1 agent | — | Chủ duyệt bản mẫu trước đợt 2 |
| 1 | T1 → T2 → T3 | tuần tự, cùng worktree `P:\ba-qt` | T0 | Đụng `payload.config.ts`, `custom.scss`, `importMap.js` |
| 2 | T4, T5, T6→T7, T8, T9, T10, T11, T12, T13, T14 | song song, mỗi task một worktree | T3 | Danh sách file không giao nhau; T7 sau T6 trong cùng worktree |
| 3 | T15 → T16 | tuần tự trên nhánh tích hợp | cả đợt 2 đã gộp | |

Cách dựng đợt 2 (như đợt hiệu ứng trước đây đã làm với `P:\ba-t7`, `P:\ba-t8`):
- Mỗi task một nhánh `quan-tri-t<N>` tách từ `quan-tri` sau khi T3 xong, worktree `P:\ba-qt-t<N>`, CSDL test riêng (`DATABASE_URL_TEST` trỏ tới `qk_test_qt<N>` trong container `qk-postgres-test`), cổng e2e riêng (`E2E_PORT=33<N>`), `web/media` là junction tới `P:\ba\web\media` (xóa junction bằng `cmd /c rmdir` trước khi xóa thư mục worktree).
- Nếu chạy ít agent hơn: ưu tiên T6→T7, T5, T4, T8 (luồng kho hằng ngày), rồi T10, T11, T9, T13, T14, T12.
- Gộp về `quan-tri` theo thứ tự xong trước gộp trước. Xung đột chỉ có thể ở `importMap.js` (T13): sinh lại bằng `pnpm generate:importmap`.
- Mỗi task có hai agent: một agent làm, một agent rà soát mới tinh chỉ nhận diff + task (không nhận kết luận của agent làm). Rà soát xong mới gộp.

Lời giao việc mẫu (thay `<N>` và tên task):

```
Bạn làm task T<N> "<tên>" trong kế hoạch p:\ba\docs\superpowers\plans\2026-12-20-quan-tri-kho-giao-dien.md.
Worktree: P:\ba-qt-t<N> (nhánh quan-tri-t<N>). Chạy lệnh trong thư mục web/.
Đọc trước: mục 0, 3, 4.1–4.6, 5.4, 6, 7 của kế hoạch; task T<N> ở mục 8; phần màn hình của task ở mục 4.7; các kiểu và endpoint task dùng ở mục 5. Đọc web/AGENTS.md.
Làm đúng thứ tự các bước của task: viết test trước, chạy cho thấy đỏ, viết code, chạy cho thấy xanh.
Chỉ sửa file trong danh sách "Files" của task. Thấy cần sửa file khác thì dừng và báo lại, nêu lý do.
Không đổi schema, không sửa src/lib/inventory/{valuation,ledger,vouchers,tx}.ts và src/hooks/*.
Biến môi trường: DATABASE_URL_TEST trỏ tới CSDL test qk_test_qt<N>; E2E_PORT=33<N>. Không in giá trị biến môi trường ra.
Báo cáo khi xong: danh sách file đã đổi; đầu ra thật của pnpm lint, pnpm exec tsc --noEmit, pnpm test:unit, pnpm test:int và spec e2e của task; ảnh chụp các màn hình ở 1440px và 390px; điều gì chưa làm được và vì sao; điều gì trong kế hoạch bạn thấy sai hoặc thiếu.
```

---

## 10. Câu hỏi chờ chủ quyết

**Chủ đã trả lời ngày 22/12/2026:** 1 duyệt bản mẫu; 2 tồn lâu = 90 ngày; 3 doanh thu gồm VAT; 4 cửa hàng **không có** máy quét mã vạch (ô thêm sản phẩm vẫn nhận gõ phím như bình thường, không làm gì riêng cho máy quét); 5 giữ hành vi chép phiếu hiện tại + cảnh báo; 6 ngưỡng sắp hết 3 chiếc; 7 logo màu gốc.

Không câu nào chặn đợt 0 và đợt 1. Mặc định ghi trong ngoặc sẽ được dùng nếu chưa có trả lời.

1. Duyệt bản mẫu `docs/mock/quan-tri.html` (màu, bố cục, con dấu). Chặn đợt 2.
2. "Tồn lâu" là bao nhiêu ngày không xuất? (90 ngày)
3. "Doanh thu" trên Tổng quan là tiền gồm VAT hay chưa VAT? (gồm VAT, như hiện nay; lãi gộp vẫn tính trên số chưa VAT và có ghi chú)
4. Cửa hàng có dùng máy quét mã vạch không, và SKU có in thành mã vạch trên hàng không? (chưa; ô thêm sản phẩm vẫn nhận máy quét kiểu bàn phím)
5. Chép một phiếu **đã ghi sổ** thành phiếu mới: ngày chứng từ lấy hôm nay hay giữ ngày cũ? (giữ như hiện nay và hiện cảnh báo trên phiếu chép; đổi hành vi server là việc riêng, ngoài kế hoạch này)
6. Ngưỡng "sắp hết" mặc định 3 chiếc cho mọi mã có hợp không, hay cần đặt theo danh mục? (giữ 3, sửa từng mã trong form sản phẩm)
7. Logo hồng sen cạnh màu cam ở menu: dùng dấu logo màu gốc hay bản một màu mực? (màu gốc)

---

## 11. Tiến độ

Cập nhật sau mỗi task. Nhánh `quan-tri`, worktree `P:\ba-qt`. Sổ chi tiết: `P:\ba-qt\.superpowers\sdd\2026-12-20-quan-tri-kho-giao-dien\progress.md`.

| Task | Trạng thái | Commit | Ghi chú |
|---|---|---|---|
| T0 | Xong, chủ đã duyệt | f765e15 | Bản mẫu `docs/mock/quan-tri.html` |
| T1 | Xong, đã rà soát | 39ea118, 5464aad | Nền sáng, tiếng Việt, IBM Plex, logo, nhãn; ô ngày dd/MM/yyyy; test nhãn |
| T2 | Xong, đã rà soát | bb5efd5, 415f41d | 17 thành phần dùng chung; biểu đồ định dạng ở server; tiêu đề bảng dính |
| T3 | Xong, đã rà soát | ea822e5, 58d56aa | Menu trái, staffCtx + chốt chặn test, staffEndpoint, kỳ báo cáo, 8 view và 8 endpoint đăng ký sẵn |
| T4 | Xong, đã rà soát, đã gộp | d285595, b09d34d | Tổng quan: việc hôm nay, 4 chỉ số, biểu đồ, cần nhập hàng (ưu tiên mã có bán), Suspense |
| T5 | Xong, đã rà soát, đã gộp | 0bff2ae, 7d4c6f0 | Danh sách phiếu: tab đếm, lọc URL, menu Tạo phiếu 6 loại, Suspense |
| T6 | Xong, đã rà soát, đã gộp | 5b9887a | voucherDoc, productIndex, dán từ Excel, xem trước ghi sổ + 2 endpoint |
| T8 | Xong, đã rà soát, đã gộp | a9442a2, 32df8e3, b078b04 | Tồn kho: tab tình trạng, tìm không dấu, khóa cột SKU, chọn mã lập phiếu, tải Excel |
| T7 | Xong, đã rà soát, đã gộp | 68f4b80, a8a77af, 3eea20b | Trình soạn/xem phiếu: bàn phím, dán Excel, kiểm kê có tab, 1.100 dòng, con dấu, xóa phiếu nháp; bản mẫu t7-phieu-kiem-ke.html |
| T11 | Xong, đã rà soát, đã gộp | 2b08a4a, 60e999d | Màn Excel, xem trước dryRun, bản mẫu t11-excel.html |
| T10 | Xong, đã rà soát, đã gộp | e4beb27, cdddc5f, 90142e1 | 4 báo cáo trong vỏ quản trị, chọn kỳ nhanh, ô tổng, biểu đồ, đi xuống chứng từ, bản mẫu t10-bao-cao.html |
| T9 | Xong, đã rà soát, đã gộp | 8cb6709, 6536084, a32935c, bb97350 | Sổ kho chỉ đọc, lọc kỳ/sản phẩm/lý do/chứng từ, Excel tối đa 20.000 dòng, bản mẫu t9-so-kho.html |
| T13 | Xong, đã rà soát, đã gộp | ae4ed89, ced0f1c, 139b7e3 | Khối Mua hàng (NCC), Tồn kho (SP), ô danh sách có chữ; sửa tràn 390 của header Payload |
| T14 | Xong, đã rà soát, đã gộp | e09d856, 9cf5ba2, 083e48b | Bảng lệnh Ctrl+K, tìm toàn cục, danh mục nạp lại sau 60 giây, bản mẫu t14-bang-lenh.html |
| T12 | Xong, đã rà soát, đã gộp | caabd4a, 60b6c52, 153241c | Tạo đơn nhanh trong vỏ quản trị, dấu tích H12, bản mẫu t12-tao-don.html |
| T15 | Xong, đã rà soát | 4aa22d9, 24855a2 | Trang in tách khỏi khung trang khách, đường dẫn cũ chuyển 307 ở server |
| T16 | Xong; đợt sửa sau rà soát toàn nhánh xong | 88197b2, 4d23711, d245880, 435c104, 56204a8, 1ca9600, eee136d, dcf915f | verify:code xanh ở eee136d |

### Trạng thái ngày 22/12/2026 (tạm dừng theo yêu cầu chủ)

- T0–T16 xong, mỗi task đã rà soát (spec + chất lượng) và sửa theo rà soát; tất cả gộp vào nhánh `quan-tri` (worktree `P:\ba-qt`). Chưa push, chưa gộp `main`.
- Kiểm toàn bộ ở cuối T16: unit 535, int 231, check:migrations OK, e2e 188 qua / 1 bỏ qua / 0 lỗi (2 worker), LCP trang chủ 1308 ms (trước 1756 ms), trang sản phẩm 1064 ms. Axe không lỗi nghiêm trọng ở 8 màn; 390px không cuộn ngang ở 11 màn.
- Rà soát toàn nhánh (3 phần): server sẵn sàng; giao diện cần sửa 4 điểm: (1) phiếu kiểm kê, tab Khớp/Thừa/Thiếu làm mất dòng đang gõ → có thể lưu sai số đếm; (2) rời trang bằng Ctrl+K hoặc nút Back không hỏi khi phiếu chưa lưu; (3) link sắp xếp cột và breadcrumb dưới 44px trên màn cảm ứng; (4) dán từ Excel bỏ sót dòng SKU dạng "SKU-001". Cộng một số điểm nhỏ.
- Đợt sửa cuối đang làm dở thì dừng: đã commit `56204a8` (các sửa nhỏ phía server). Phần còn lại (4 điểm trên + điểm nhỏ giao diện) nằm trong `git stash` của `P:\ba-qt`: "fix-wave WIP chua kiem…", **chưa chạy kiểm tra**. Muốn làm tiếp: `git -C P:\ba-qt stash pop`, chạy `pnpm verify:code`, rồi rà soát lại phần sửa.
- Câu hỏi cho chủ: "Tháng này" đang so với **cả** tháng trước (theo kế hoạch), nên đầu tháng các chỉ số hay hiện giảm; có muốn so cùng số ngày của tháng trước không? Nhãn "Build PC" trong yêu cầu tư vấn đã đổi thành "Lắp máy bộ" ở quản trị, trang khách vẫn ghi "Build PC". Form sản phẩm hiện số tồn hai lần (khối Tồn kho mới + các trường chỉ đọc cũ).
- Xem thử: trong `P:\ba-qt\web` chạy `pnpm dev -p 3401` với `DATABASE_URL` trỏ CSDL **qk_kho_view** (có schema kho) và `PAYLOAD_MIGRATING=true`. **Không** chạy vào `qk_dev`: CSDL đó chưa có schema kho, Payload sẽ hỏi đẩy schema có thể mất dữ liệu → http://localhost:3401/admin. Bản mẫu: `docs/mock/quan-tri.html` và `docs/mock/quan-tri/*.html`; ảnh màn thật cuối: `docs/mock/quan-tri/shots/final-*.png`.

### Cập nhật 22/12/2026, đã làm tiếp

- Đợt sửa sau rà soát toàn nhánh đã xong: `56204a8` (server), `1ca9600` (trình soạn phiếu: tab kiểm kê giữ dòng đang gõ, hỏi trước khi rời trang chưa lưu qua Ctrl+K / liên kết / Back, dán Excel không bỏ "SKU-001", gõ đúng SKU lấy đúng mã), `eee136d` (giao diện chung: vùng bấm 44px, tên mục menu, khóa trang sau ngăn kéo, tờ in quay lại sau đăng nhập), `dcf915f` (4 điểm nhỏ còn lại).
- Kiểm: `verify:code` ở `eee136d`: unit 549, int 231, check:migrations OK, e2e 192 qua / 1 bỏ qua; đo tốc độ trang chủ một lần 2712 ms (vượt mốc 2500), chạy lại 2/2 qua; đợt sửa không đụng file trang khách. Sau `dcf915f`: unit 551, e2e các màn liên quan 40/40.
- Rà soát lại có giới hạn: mọi điểm đã xử lý, không có lỗi nghiêm trọng mới. `dcf915f` không rà soát lại (4 sửa nhỏ, mỗi sửa có test riêng).
- Còn lại: chủ duyệt bằng mắt, rồi quyết định gộp `quan-tri` → `kho-gia-von` / `main` (chưa push, chưa gộp). Câu hỏi cho chủ vẫn như mục trên.

### Đã gộp vào main (22/12/2026)

- `main` tiến thẳng (fast-forward) lên `fb5cb21`, gồm cả kế hoạch 1 (kho và giá vốn, nhánh `kho-gia-von`) và kế hoạch quản trị: 112 commit. **Chưa push** lên origin.
- Kiểm trên `main` ở `P:\ba`: `pnpm install` không đổi lockfile, `tsc` sạch (sau khi xóa cache `.next*` cũ còn trỏ tới trang `/nhanh/*` đã xóa), unit 551/551. E2e đầy đủ đã chạy trên cùng mã ở `P:\ba-qt`.
- Trước khi triển khai thật: chạy `payload migrate` (các migration kho của kế hoạch 1) trước khi build, theo `docs/deploy.md`; nhập tồn đầu kỳ thử trên bản sao CSDL.
- CSDL dev `qk_dev` **chưa có schema kho**: chạy `pnpm dev` của `main` vào `qk_dev` sẽ bị hỏi đẩy schema có thể mất dữ liệu. Dùng `qk_kho_view` (hoặc chạy migrate trên bản sao).
