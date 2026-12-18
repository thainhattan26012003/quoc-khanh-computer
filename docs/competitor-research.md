# Nghiên cứu web đối thủ và web tham khảo (UI/UX)

Ngày khảo sát: 18/12/2026. Viết cho đợt làm lại giao diện của Quốc Khánh Computer. Yêu cầu mới: **giao diện sáng hoàn toàn, không có khu nền tối**.

**Cách làm**
- Mở từng site trong Chrome trên máy tính, khung nhìn 1536×639. Đo màu và font bằng `getComputedStyle`, có chụp màn hình.
- Tải HTML và CSS bằng curl để lấy mã màu, biến CSS và font.
- Không thu nhỏ được cửa sổ về khổ điện thoại. Vì vậy phần mobile lấy từ HTML tải với User-Agent iPhone, và được ghi là **(suy ra)**.
- Một trợ lý khảo sát các site quốc tế và trang hãng bằng curl và WebFetch. Kết quả đó cũng ghi nguồn đầy đủ.
- Ký hiệu: không ghi gì là **đã thấy** (ảnh chụp, style đo được, chữ trên trang, file CSS). **(suy ra)** là kết luận của người viết.
- Đây là mùa Noel, nên vài site đang có trang trí theo mùa. CSS của Next.js đổi tên file mỗi lần deploy, nên link file CSS có thể hết hạn.

**Không vào được** (không đoán hình thức của các site này):
- Micro Center, B&H, Scan, PCPartPicker: lỗi 403 Cloudflare.
- Mouser: trả về trang "Access Denied".
- MSI: lỗi 403 Akamai.
- Digi-Key: curl bị chặn, nên không có màu. WebFetch đọc được một phần trang lọc.
- HACOM: curl bị 403, nhưng mở bình thường trong Chrome.

---

## 1. Tóm tắt

- **Sáng là chuẩn chung, phần tối chỉ nằm ở mép trang.** Phần thân trang của mọi chuỗi đã xem đều trắng hoặc xám rất nhạt (`#f5f5f5`, `#f8f8fc`, `#f2f4f7`). Phần tối chỉ ở header hoặc footer. Ví dụ: footer GearVN `#0a0a0a`, header và footer TNC `#29324e`, header Phi Long `#000`. Phong Vũ, Thế Giới Di Động, Dell, Lenovo và ASUS sáng từ đầu đến cuối trang. Ngay cả Logitech G, trang chủ chủ yếu tối, vẫn để trang danh sách chuột chủ yếu sáng. → Giao diện sáng toàn bộ là hướng an toàn và có tiền lệ.
- **Màu đỏ hoặc cam tươi kèm chữ trắng thường thiếu độ tương phản.**
  - Đã tính tỷ lệ tương phản cho chữ trắng trên các màu này: nút HACOM `#ed1b24` đạt 4.39:1, xanh An Phát `#546ce8` đạt 4.48:1, token đỏ GearVN `#e53935` đạt 4.23:1, cam Newegg `#FF6600` đạt 2.94:1. Mức tối thiểu cho chữ thường là 4.5:1.
  - Nên dùng màu nhấn đậm hơn (ví dụ `#c8102e`, đạt 5.88:1), hoặc đặt chữ tối trên nền màu tươi như cách Thế Giới Di Động làm (10.16:1).
- **Thẻ sản phẩm tốt có một dòng thông số ngắn.**
  - GearVN ghi nhân CUDA, xung nhịp, VRAM và bus ngay trên thẻ VGA. Thế Giới Di Động ghi inch, RAM và SSD.
  - Baymard ghi nhận 50% site hiển thị chưa đủ thông tin trên thẻ.
- **Bộ lọc nên theo cách nghĩ của khách Việt.** Nghĩa là có khoảng giá theo "triệu" kèm ô tự nhập, nhóm "Nhu cầu", nút "Còn hàng" và số lượng sản phẩm ở mỗi lựa chọn. HACOM làm đủ cả bốn. Ngoài ra nên có chip hiện các lọc đang chọn (28% site không có, theo Baymard).
- **Liên hệ người thật luôn trong tầm tay, kèm giờ làm việc.** Hầu hết các chuỗi đã xem có nút Zalo, Messenger và gọi điện nổi ở góc phải, kèm giờ như "8h30–21h". Riêng trang chủ TNC không thấy nút nổi nào. Riêng HACOM chia Zalo theo 3 bộ phận. Với cửa hàng một chủ, chỉ cần một nút Zalo dẫn thẳng đến chủ cửa hàng.
- **Khách được đặt hàng mà không phải đăng nhập.**
  - Thế Giới Di Động gộp giỏ hàng và đặt hàng vào một trang, không cần tài khoản. Bấm "Mua ngay" ở Phong Vũ thì bị chuyển sang trang đăng nhập.
  - Theo Baymard, 18% người mua bỏ đơn vì bị bắt tạo tài khoản. Một checkout lý tưởng chỉ có 12–14 phần tử form.
- **Build PC không cần bộ máy kiểm tra tương thích phức tạp.**
  - Trong trình Build PC của GearVN, đã chọn CPU socket LGA 1700 nhưng danh sách bo mạch chủ vẫn còn bo AM4 (A520M). Nhiều bo chỉ được gắn nhãn "Chưa xác minh tương thích".
  - Cách thực tế cho cửa hàng nhỏ: có sẵn cấu hình theo ngân sách, cho khách tự chọn linh kiện, rồi gửi cấu hình qua Zalo để chủ cửa hàng kiểm tra.
- **Không nên học những thứ làm rối trang.** Ví dụ: pop-up ngay khi vào trang (Phúc Anh, CellphoneS), banner quảng cáo hai bên mép (An Phát, Memoryzone, Nguyễn Công), nhiều carousel, hiệu ứng tuyết rơi, video livestream đè lên trang sản phẩm. Baymard ghi nhận 46% site có carousel gặp lỗi khả dụng.

---

## 2. Bảng tổng quan các site

Mã màu là giá trị đo được trên trang (computed) hoặc lấy từ file CSS ghi trong cột nguồn.

| Site | Sáng / tối | Nền | Màu nhấn | Font | Điểm mạnh nổi bật | Nguồn |
|---|---|---|---|---|---|---|
| GearVN | Thân sáng. Header đỏ `#c10007`, footer đen `#0a0a0a` | `#f5f5f5`, thẻ `#ffffff` | Token `--color-primary` `#e53935`; giá và header `#c10007` | Inter, 16px | Lọc VGA theo thông số; tìm kiếm gợi ý có ảnh và giá, hiểu chữ không dấu; khối dịch vụ trên trang sản phẩm; Build PC | [trang chủ](https://gearvn.com/), [CSS token](https://gearvn.com/_next/static/chunks/0ni2tc_vkct7i.css), [VGA](https://gearvn.com/collections/vga-card-man-hinh) |
| Phong Vũ | Sáng toàn bộ. Header trắng, chỉ có thanh tiện ích mảnh màu xanh | `#f8f8fc` | `#1435c3` (cả thẻ meta theme-color) | Roboto, 14px | Cột danh mục luôn hiện trên trang chủ; mục "Chọn mua theo nhu cầu"; 3 nút liên hệ nổi | [trang chủ](https://phongvu.vn/), [CSS](https://shopfront-cdn.tekoapis.com/_next/static/css/de0a2f46d553deee.css) |
| An Phát | Sáng. Header xanh, banner dày | `#edeef2` | `#546ce8` | Roboto, 14px | Trang sản phẩm ghi "Hiện đang có tại showroom" kèm SĐT từng showroom; "Giá đã có VAT"; bảo hành 36 tháng | [trang chủ](https://www.anphatpc.com.vn/), [CSS](https://www.anphatpc.com.vn/template/2024/script/web_pc_2020.css) |
| HACOM | Thân sáng. Footer navy `#0f172a` | `#ffffff` | Nút `#ed1b24` chữ trắng | Inter, 13px | Bộ lọc có đếm số; nút "Sẵn hàng"; lọc theo chi nhánh; trang sản phẩm ghi "PSU khuyến nghị" | [trang chủ](https://hacom.vn/), [VGA](https://hacom.vn/vga-card-man-hinh) |
| Phúc Anh | Thân sáng, nhưng nền body là ảnh tuyết theo mùa | ảnh `wall.jpg`, khối `#ffffff` | `#2842b3` | Arial/Verdana, 13px | Nút liên hệ ghi giờ (8h–21h); nút "So sánh" nổi | [trang chủ](https://www.phucanh.vn/), [CSS](https://www.phucanh.vn/template/2019/script/style.css) |
| Memoryzone | Sáng. Header xanh lá | `#ffffff` | `--primary-color` `#0a804a` | Inter/Lato (`--mz-font`), 14px | Màu nhận diện riêng (xanh lá), khác hẳn nhóm đỏ và xanh dương | [trang chủ](https://memoryzone.com.vn/) |
| Nguyễn Công PC | Thân sáng. Header gradient xanh đậm (thấy trên ảnh chụp) | `#ffffff` | `#0f5b99`, `#007aff` | Inter, 14px | Có mục "Đánh giá từ khách hàng" và kênh YouTube; nút chat ghi giờ 8h–22h30 | [trang chủ](https://nguyencongpc.vn/), [CSS](https://nguyencongpc.vn/static/assets/nguyencong_2023/script/style_pc.css) |
| TNC Store | Có khối tối: header và footer `#29324e`, ảnh hero tối | `#ffffff` | `--shop-color-main` `#146cda` | Chakra Petch, 14px | Font riêng tạo chất "gaming" mà không cần nền tối | [trang chủ](https://tncstore.vn/) |
| CellphoneS | Sáng. Có sẵn token chế độ tối nhưng mặc định là sáng | `#ffffff` | `#d70018` | Inter, 16px | Thanh điều hướng đáy trên mobile; nút "Liên hệ để báo giá" | [trang chủ](https://cellphones.com.vn/), [CSS](https://cellphones.com.vn/next/_next/static/css/0e627ca570bc5a62.css) |
| Thế Giới Di Động | Sáng toàn bộ. Header vàng `#ffd500`, chữ tối | `#ffffff` và `#f2f4f7` | Vàng `#ffd500`, chữ `#252a31` | Inter, 14px | Thẻ sản phẩm có chip thông số, lượt bán, đánh giá; giỏ hàng và đặt hàng một trang, không cần đăng nhập | [laptop](https://www.thegioididong.com/laptop) |
| Phi Long (Đà Nẵng) | Header đen `#000`, thân xám nhạt, hiệu ứng tuyết | `#f0f0f0` | `#c8191f` | Arial, 14px | Footer ghi 2 showroom ở Đà Nẵng và giấy phép kinh doanh | [trang chủ](https://philong.com.vn/) |
| Đà Com (Đà Nẵng) | Sáng. Header đỏ | `#f5f8fd` | `#e0052b` | sans-serif mặc định | Danh mục PC theo nhu cầu; nút Zalo và gọi điện nổi; số gọi mua ngay trên header | [trang chủ](https://maytinhdanang.vn/) |
| Newegg | Thân trắng. Header gradient navy `#0A1555` → `#0B2673` | `#ffffff`, chữ `#212121` | Cam `#FF6600` / `#E85500`, xanh `#1061CD` | Open Sans | Lọc theo "Max GPU Length" và "Recommended PSU Wattage"; nút "Add to PC build list" | [CSS](https://c1.neweggimages.com/WebResource/Themes/WWW/CSS/Home-2d3c93019c.css), [GPU](https://www.newegg.com/GPUs-Video-Graphics-Cards/SubCategory/ID-48) |
| Overclockers UK | Thân xám nhạt, header đen `#000` | `#F1F3F4`, chữ `#3C3A3A` | Nút `#000`; xanh lá `#198754` | Lato | Dải cam kết ngay dưới header; khối "The Overclockers UK Difference"; lọc kích thước theo mm | [CSS](https://www.overclockers.co.uk/on/demandware.static/Sites-Overclockers-UK-Site/-/en_GB/v1797559347286/css/global.css), [VGA](https://www.overclockers.co.uk/pc-components/graphics-cards) |
| Dell | Sáng. Header trắng, viền `#d2d2d2` | trắng (suy ra) | `#0672CB` | Roboto | Dòng "Questions? Call … or Click to Chat"; thẻ cấu hình dựng sẵn, mỗi thẻ có giá riêng | [trang chủ](https://www.dell.com/en-us), [laptop](https://www.dell.com/en-us/shop/laptops/scr/laptops) |
| Lenovo | Sáng. Header trắng | `#ffffff`, chữ `#111` | Đỏ `#E1251B`, xanh `#294E95` | Noto Sans / Lato | Thẻ chọn dòng máy, mỗi dòng một câu mô tả nhu cầu | [CSS](https://ap-ss.static.pub/s/SystemFragment/globalResource/css/globalCss.431ffbc5efc0725e.css), [laptop](https://www.lenovo.com/us/en/laptops/) |
| ASUS VN | Sáng. Header trắng, viền `#ccc` | không thấy rule cho body | `#006CE1` | TT Norms Pro, Roboto | Khoảng giá ghi theo "Triệu"; ngăn lọc có nút "Chấp thuận" | [laptop](https://www.asus.com/vn/laptops/for-home/all-series/), [CSS](https://www.asus.com/_nuxt/default-rvxvwDhL1214.css) |
| Logitech G | Trang chủ chủ yếu tối; trang danh sách chuột chủ yếu sáng (79 lớp light so với 9 lớp dark) | trắng (`.mode-light`) | `#00b8fc` | Brown | Lưới sản phẩm để sáng; có quiz "Help Me Choose" | [chuột](https://www.logitechg.com/en-us/products/gaming-mice.html), [CSS](https://www.logitechg.com/_app/immutable/assets/0.2W5_bOme.css) |
| Digi-Key | Không lấy được CSS | — | — | — | Kết quả dạng bảng, mỗi thông số một cột; nút "Apply All" | [lọc tụ điện](https://www.digikey.com/en/products/filter/aluminum-electrolytic-capacitors/58) |

**Các site sáng giữ được độ tương phản bằng cách nào**

- **Chữ chính rất đậm nhưng không đen tuyền.** Ví dụ: GearVN `#1a1a1a` trên `#f5f5f5` (15.96:1), Thế Giới Di Động `#252a31` trên trắng (14.44:1), Phong Vũ `#333333` trên `#f8f8fc` (11.93:1), Overclockers `#3C3A3A` trên `#F1F3F4` (10.15:1).
- **Tách khối bằng nền xám rất nhạt sau thẻ trắng, không dùng nền tối.** GearVN dùng `#f5f5f5`, Phong Vũ `#f8f8fc`/`#f3f3f7`, Thế Giới Di Động `#f2f4f7`, Overclockers `#F1F3F4`.
- **Chỉ dùng màu đậm cho giá và nút chính.** Ví dụ: giá trên GearVN màu `#c10007`, đậm 700, cỡ 20px (6.42:1). Giá gốc màu `#737373`, 15px, gạch ngang (4.74:1).
- **Header màu tươi thì chữ trên đó phải tối.** Thế Giới Di Động đặt chữ `#252a31` trên nền vàng `#ffd500`, đạt 10.16:1.
- **Lỗi hay gặp là chữ trắng trên màu tươi.** Đã thấy nút chữ trắng trên `#ed1b24` ở HACOM (4.39:1) và chữ trắng trên dải xanh `#546ce8` ở An Phát (4.48:1). Cả hai đều dưới 4.5:1. Nếu đặt chữ trắng lên cam `#FF6600` của Newegg thì chỉ đạt 2.94:1 (chưa kiểm tra Newegg có làm vậy không). Với Phong Vũ, màu `#82869e` xuất hiện nhiều nhất trong CSS. Nếu dùng màu này làm chữ trên nền trắng thì chỉ đạt 3.59:1.

Các tỷ lệ trên do người viết tự tính theo công thức WCAG ([1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)).

---

## 3. Từng nhóm chức năng

### 3.1 Header và tìm kiếm

**Header**
- **GearVN:** ô tìm kiếm ở giữa, rồi "Hotline 1900.5301", "Hệ thống Showroom", "Tra cứu đơn hàng", giỏ hàng, "Đăng nhập". Hàng menu bên dưới có "Tra cứu bảo hành", "Dịch vụ tận nhà", "Build PC". ([GearVN](https://gearvn.com/))
- **Phong Vũ:** thanh tiện ích mảnh phía trên (showroom, hotline, "Xây dựng cấu hình"). Ô tìm kiếm ghi "Bạn muốn mua gì hôm nay...". Dưới ô có từ khóa phổ biến. ([Phong Vũ](https://phongvu.vn/))
- **HACOM:** có nút chọn vùng "Miền Bắc / Miền Trung / Miền Nam". Ô tìm kiếm có biểu tượng micro và camera. Chưa thử hai chức năng này. ([HACOM](https://hacom.vn/))
- **Đà Com:** số "Gọi mua hàng" đặt ngay trên header. Đây là cách làm hợp với cửa hàng nhỏ. ([Đà Com](https://maytinhdanang.vn/))
- **Dell:** dưới menu có dòng cố định "Questions? Call … or Click to Chat". ([Dell](https://www.dell.com/en-us/shop/laptops/scr/laptops))
- **Overclockers UK:** dưới header có dải cam kết "Flexible Delivery… | 4.7/5 Trustpilot…". ([OcUK](https://www.overclockers.co.uk/))

**Tìm kiếm**
- **GearVN, gõ thử "rtx 5060":**
  - Gợi ý 5 sản phẩm, mỗi dòng có ảnh nhỏ, tên (phần khớp được tô đỏ), giá và giá gốc.
  - Cuối danh sách có "Xem tất cả kết quả".
- **GearVN, gõ không dấu "ban phim co":** vẫn ra đúng "Bàn phím cơ…". ([GearVN](https://gearvn.com/collections/vga-card-man-hinh))
- **Newegg:** ô tìm kiếm nhận cả số model và mã hàng ("keywords, model number or item number"). ([Newegg](https://www.newegg.com/))

### 3.2 Menu và điều hướng danh mục

- **GearVN:**
  - Nút "DANH MỤC" mở mega menu với các nhóm Laptop, PC GVN, "Main, CPU, VGA", "Case, Nguồn…".
  - Trang chủ có một hàng icon danh mục: Laptop, PC, Màn hình, Mainboard, CPU, VGA, RAM, Ổ cứng, Chuột, Bàn phím, Tai nghe, Case, Tản nhiệt. ([GearVN](https://gearvn.com/))
- **Phong Vũ và An Phát:** cột danh mục bên trái luôn mở trên trang chủ. ([Phong Vũ](https://phongvu.vn/), [An Phát](https://www.anphatpc.com.vn/))
- **Chọn theo nhu cầu:**
  - HACOM: chip "Nhu cầu sử dụng: Gaming / Đồ họa – Kiến trúc / Phổ thông – Văn phòng" ngay đầu trang danh mục. ([HACOM VGA](https://hacom.vn/vga-card-man-hinh))
  - Phong Vũ: hàng icon "Chọn mua laptop theo nhu cầu". ([Phong Vũ laptop](https://phongvu.vn/c/laptop))
  - Lenovo: thẻ chọn dòng máy, mỗi dòng một câu, ví dụ "LOQ – Budget-friendly gaming laptops…". ([Lenovo](https://www.lenovo.com/us/en/laptops/))
- **Newegg:** menu có mục "Build Tools & Resources" (Help me build / find / optimize). ([Newegg](https://www.newegg.com/))

### 3.3 Thẻ sản phẩm

- **GearVN (VGA):**
  - Tên, rồi một hàng chip thông số: nhân CUDA, xung nhịp, VRAM, bus.
  - Giá gốc màu xám, gạch ngang. Chip `-2%` màu đỏ. Giá bán đỏ đậm.
  - Có "Thêm vào so sánh". ([GearVN VGA](https://gearvn.com/collections/vga-card-man-hinh))
- **Thế Giới Di Động:**
  - Nhãn "Trả chậm 0%" và "Quà 100.000₫".
  - Chip thông số (14 inch, RAM 16 GB, SSD 512 GB) và chip phiên bản (8GB/256GB).
  - Giá, giá gốc, phần trăm giảm, điểm đánh giá 4.9, "Đã bán 7k", "So sánh". ([TGDĐ laptop](https://www.thegioididong.com/laptop))
- **Phong Vũ:**
  - Nhãn "TIẾT KIỆM 3.900.000 ₫", hãng, cấu hình ghi trong ngoặc ở tên, "COMBO GIẢM ~1.000.000 ₫".
  - Phần trăm giảm hiện cả số thập phân ("-15,01%"). ([Phong Vũ laptop](https://phongvu.vn/c/laptop))
- **An Phát:** "Mã SP", số lượt đánh giá, giá, "4 khuyến mại", "Còn hàng", "So sánh", "Đặt hàng". Một số thẻ có thêm "Giá Build PC". ([An Phát VGA](https://www.anphatpc.com.vn/vga-card-man-hinh.html))
- **Overclockers UK:**
  - Thông số tóm trong 1 dòng ("48GB, 2x24GB, DDR5, 5600MHz…").
  - Giá ghi "Incl. VAT", trạng thái "In Stock".
  - Có số đếm khẩn cấp ("20+ Viewed in 24H"), xem mục 5. ([OcUK VGA](https://www.overclockers.co.uk/pc-components/graphics-cards))
- **Newegg:** huy hiệu xếp hạng, số đánh giá, "Model #", "Save: 19%", "Free Shipping", ô "Compare". ([Newegg GPU](https://www.newegg.com/GPUs-Video-Graphics-Cards/SubCategory/ID-48))
- **Baymard:**
  - 50% site hiển thị chưa đủ thông tin trên thẻ.
  - Mỗi thẻ nên có 5 thứ: giá, tên hoặc loại hàng, ảnh, điểm đánh giá kèm số lượt, các phiên bản.
  - Hàng nặng thông số thì thêm thông số chính. Ví dụ với laptop: cỡ màn hình và dung lượng ổ. ([Baymard](https://baymard.com/blog/product-listing-information))

### 3.4 Trang danh mục và bộ lọc

**Các site Việt Nam**
- **HACOM** làm đầy đủ nhất:
  - Mỗi lựa chọn có số đếm, ví dụ "GDDR7(193)".
  - Mức giá chia 10 khoảng ("Dưới 2 triệu" … "Trên 24 triệu"), có thêm ô tự nhập khoảng giá và thanh trượt.
  - Thanh công cụ: "Tìm thấy 314 kết quả", nút "Sẵn hàng", "Tất cả chi nhánh HACOM", nút "Build PC" và sắp xếp.
  - ([HACOM VGA](https://hacom.vn/vga-card-man-hinh))
- **GearVN:**
  - Khoảng giá có 5 mức tự tính từ dữ liệu ("Từ 7.6 triệu – 13.1 triệu"), kèm ô "Hoặc nhập khoảng giá phù hợp với bạn".
  - Lọc theo Dòng sản phẩm, Dòng VGA, Thương hiệu, Số nhân CUDA, Xung nhịp.
  - Sắp xếp theo giá tăng hoặc giảm.
  - ([GearVN VGA](https://gearvn.com/collections/vga-card-man-hinh))
- **Phong Vũ:** thanh trượt giá từ 0đ đến 225.000.000đ, lọc Thương hiệu, Series, Nhu cầu, CPU. Có 5 cách sắp xếp. ([Phong Vũ laptop](https://phongvu.vn/c/laptop))
- **An Phát:** thanh lọc nằm ngang (Hãng, Giá, Series GPU, Dung lượng…). Sắp xếp có cả "Còn hàng" và "Lượt xem". ([An Phát VGA](https://www.anphatpc.com.vn/vga-card-man-hinh.html))
- **Thế Giới Di Động:** nút "Lọc", hàng logo hãng dùng làm lọc nhanh, chip "Laptop AI / Laptop Gaming", tab sắp xếp. ([TGDĐ laptop](https://www.thegioididong.com/laptop))

**Các site quốc tế và trang hãng**
- **Newegg:**
  - 38 nhóm lọc, trong đó có **Max GPU Length** và **Recommended PSU Wattage**.
  - Có "Clear All" và "Search Within".
  - ([Newegg GPU](https://www.newegg.com/GPUs-Video-Graphics-Cards/SubCategory/ID-48))
- **Overclockers UK:** lọc tình trạng hàng (có cả "Built To Order"), lọc dài/rộng/cao theo mm. ([OcUK](https://www.overclockers.co.uk/pc-components/graphics-cards))
- **ASUS VN:** khoảng giá theo "Triệu", nhóm "Theo Nhu Cầu". Ngăn lọc có hai nút "Hủy bỏ / Chấp thuận". ([ASUS VN](https://www.asus.com/vn/laptops/for-home/all-series/))
- **Digi-Key:** nút "Apply All" để áp dụng nhiều lọc một lần. Kết quả dạng bảng, mỗi thông số một cột. ([Digi-Key](https://www.digikey.com/en/products/filter/chip-resistor-surface-mount/52))

**Nghiên cứu Baymard**
- 28% site không có phần tổng hợp các lọc đang chọn.
- Trên mobile nên dùng một hàng chip cuộn ngang.
- Không nên chỉ hiện số lượng lọc đã chọn.
- Hàng nặng thông số thì chip nên ghi cả tên thuộc tính, ví dụ "Width: 90cm".
- ([Baymard](https://baymard.com/blog/how-to-design-applied-filters))

Chưa kiểm tra chip lọc đang chọn trên các site Việt Nam.

### 3.5 Trang chi tiết sản phẩm (PDP)

- **HACOM:**
  - Khối giá ghi "Giá niêm yết", "Giá mua online" và "Tiết kiệm 20.000.000 VND (-7%)".
  - Trả góp ghi rõ tiền mỗi tháng (6 tháng, và 12 tháng qua thẻ VISA). Có dòng "Giá đã bao gồm VAT".
  - Có "Mã sản phẩm", "Bảo hành: 36 tháng", "Tình trạng: Còn hàng" và 3 nút (Thêm vào giỏ / Mua ngay / Trả góp 0%).
  - Thông số nổi bật có "PSU khuyến nghị: 1200W".
  - ([HACOM PDP](https://hacom.vn/card-man-hinh-asus-rog-astral-geforce-rtx-5090-32gb-oc-gddr7-edition-20-vgas0867))
- **An Phát:**
  - "[Giá đã có VAT]", "Giá Build PC (đủ cpu, main, ram, ssd, nguồn, case)", "Bảo hành: 36 tháng".
  - Mục "HIỆN ĐANG CÓ TẠI SHOWROOM" ghi địa chỉ và SĐT riêng của từng showroom.
  - 3 nút: Đặt mua ngay / Cho vào giỏ / Mua trả góp.
  - ([An Phát PDP](https://www.anphatpc.com.vn/vga-asus-dual-rtx-5060-8gb-gddr7-oc-dual-rtx5060-o8g.html))
- **GearVN:**
  - Ảnh có tab "Thực tế". Có "Thông số nổi bật" và nút "Xem tất cả thông số".
  - Với sản phẩm đã xem, nút chính là **"Tư vấn ngay"**, kèm dòng "Giá tốt hơn khi build PC trọn bộ".
  - Khối "Thu cũ… Định giá qua Zalo".
  - Khối "Dịch vụ VIP" dính bên phải: giao hỏa tốc nội thành HCM/HN, đổi trả miễn phí 30 ngày, kỹ thuật tận nơi 1 năm, vệ sinh PC/laptop trọn đời.
  - ([GearVN PDP](https://gearvn.com/products/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6))
- **Thế Giới Di Động:**
  - Khối "Thế Giới Di Động cam kết": bộ sản phẩm gồm những gì, bảo hành chính hãng 1 năm (có link địa chỉ bảo hành), "Hư gì đổi nấy 12 tháng".
  - Giá ghi "Giá tại Hồ Chí Minh". Có gói dịch vụ đi kèm và "Mua kèm sản phẩm giảm đến 65%".
  - ([TGDĐ PDP](https://www.thegioididong.com/laptop/hp-240r-g10-core-5-120u-c3ru7at))
- **Phong Vũ:**
  - Danh sách quà, "Chọn 1 trong những khuyến mãi sau", 2 mã giảm giá, ưu đãi thẻ ngân hàng, "Mua kèm nhận ưu đãi Combo".
  - Cột ảnh và cột mua đều dính khi cuộn.
  - ([Phong Vũ PDP](https://phongvu.vn/laptop-lenovo-loq-15iph11e-83y8000mvn--s261000722))
- **Newegg:**
  - "Warranty: parts 3 years / labor 3 years", nút "Add to PC build list".
  - Bảng thông số có "Recommended PSU Wattage 750W" và "Max GPU Length 338 mm".
  - ([Newegg PDP](https://www.newegg.com/msi-rtx-5070-ti-16g-gaming-trio-oc-geforce-rtx-5070-ti-16gb-graphics-card-triple-fans/p/N82E16814137931))
- **Overclockers UK:**
  - Đếm ngược "Order within … to get it on Monday…", bảng trả góp, địa chỉ "Click & Collect".
  - Thông số có "Required Power Connectors" và "Expansion Slots Required".
  - ([OcUK PDP](https://www.overclockers.co.uk/asus-radeon-rx-9070-xt-prime-oc-16gb-gddr6-pci-express-graphics-card/GRA-ASU-04155.html))
- **Dell:** các thẻ cấu hình dựng sẵn, mỗi thẻ có giá riêng và nút "Compare selected configurations". Phần Tech Specs ghi rõ bảo hành 12 tháng. ([Dell PDP](https://www.dell.com/en-us/shop/laptop-computers/spd/dell14d14261))

### 3.6 Build PC

**GearVN** ([Build PC](https://gearvn.com/pages/build-pc))
- Có các ô gợi ý cấu hình theo nhu cầu: Gaming / Đồ họa / Văn phòng – Học tập / AI. Các ô này dùng nền tối.
- Danh sách 11 linh kiện, linh kiện bắt buộc có dấu `*`.
- Có "Tạm tính", nút "Thêm vào giỏ / Mua ngay" và các nút "Chọn lại từ đầu / Xem và in / Chia sẻ cấu hình / Tải ảnh cấu hình / Tải file cấu hình".
- Có khối "Bạn cần tư vấn về cấu hình? Liên hệ tư vấn viên".
- Cửa sổ chọn linh kiện có bộ lọc và chip socket, DDR.
- **Đã thử:** chọn CPU i5-14400F (LGA 1700), rồi mở danh sách bo mạch chủ. Danh sách có 35 bo, trong đó vẫn có bo AM4 (Gigabyte A520M-K V2). Vài thẻ gắn nhãn "Chưa xác minh tương thích".
- **(Suy ra)** Ngay cả chuỗi lớn cũng chưa chặn hết linh kiện không tương thích.

**Các site khác**
- **Phong Vũ:** tab PC Gaming / Đồ họa / Văn phòng với các máy dựng sẵn. Mỗi thẻ có chip CPU, VGA, Main, OS. ([Phong Vũ Build PC](https://phongvu.vn/buildpc))
- **An Phát:** ghi "Giá Build PC" riêng cho từng linh kiện. Một số VGA "chỉ bán kèm build PC, không bán lẻ". ([An Phát](https://www.anphatpc.com.vn/vga-gia-shock-build-pc.html))
- **Newegg:**
  - 3 mức dựng sẵn theo ngân sách ("Sub $1.2K / Sub $2.0K / Over $2.0K"), mỗi mức chọn được Intel hoặc AMD.
  - Thứ tự chọn linh kiện bắt đầu từ CPU. Có FAQ và link tính công suất nguồn.
  - Phần giao diện tương thích chạy bằng JS, nên không xem được.
  - ([Newegg builder](https://www.newegg.com/tools/custom-pc-builder))
- **Dell:** thẻ cấu hình dựng sẵn, kèm "Build your own – Customize now". ([Dell PDP](https://www.dell.com/en-us/shop/laptop-computers/spd/dell14d14261))
- **PCPartPicker, Micro Center:** bị chặn, nên không đánh giá.

### 3.7 Giỏ hàng và đặt hàng

- **Thế Giới Di Động:** bấm "Mua ngay" thì vào thẳng giỏ hàng. Trang đó gồm:
  - Danh sách hàng, dịch vụ đi kèm, quà.
  - Nút chuyển "Giao tận nơi / Nhận tại siêu thị".
  - Ô "Vui lòng cung cấp thông tin nhận hàng", mã giảm giá, tổng tiền, nút "Đặt mua".
  - **Cả quá trình nằm trên một trang, không bị hỏi đăng nhập.**
  - ([TGDĐ giỏ hàng](https://www.thegioididong.com/gio-hang-hssv))
- **Phong Vũ:** bấm "Mua ngay" thì bị chuyển sang trang đăng nhập (số điện thoại / Facebook / Google), kèm các ô đồng ý điều khoản. Không thấy lựa chọn mua không cần tài khoản. ([Phong Vũ PDP](https://phongvu.vn/laptop-lenovo-loq-15iph11e-83y8000mvn--s261000722))
- Chưa thử đặt hàng ở các site khác. Không gửi đơn nào.
- **Baymard, lý do bỏ đơn:** 40% vì chi phí phát sinh, 19% vì không tin site, 18% vì bị bắt tạo tài khoản, 17% vì checkout dài hoặc rối, 12% vì không thấy tổng tiền trước. ([Baymard](https://baymard.com/lists/cart-abandonment-rate))
- **Baymard, độ dài checkout:**
  - Trung bình 23.48 phần tử form (14.88 ô nhập). Mức lý tưởng là 12–14 phần tử (7–8 ô nhập).
  - 42% site mời tạo tài khoản trước hoặc trong lúc checkout. Nên để lời mời đó sau khi đặt hàng xong.
  - ([cart abandonment](https://baymard.com/lists/cart-abandonment-rate), [delayed account creation](https://baymard.com/blog/delayed-account-creation))

### 3.8 Tín hiệu tin cậy

**Thông tin cửa hàng và chính sách**
- **GearVN:** có trang chính sách cho giao hàng siêu tốc, vệ sinh máy trọn đời, đổi trả, kỹ thuật tận nơi. Trên trang sản phẩm có dòng "HOTLINE 1900.5301 · 8:00–21:00 mỗi ngày". ([GearVN](https://gearvn.com/))
- **An Phát:** dải trên cùng ghi địa chỉ các showroom. ([An Phát](https://www.anphatpc.com.vn/))
- **Thế Giới Di Động:** footer có tên công ty, giấy phép kinh doanh, địa chỉ và các tổng đài kèm giờ. ([TGDĐ giỏ hàng](https://www.thegioididong.com/gio-hang-hssv))
- **Phi Long:** footer ghi "Showroom Đà Nẵng" (52 Nguyễn Văn Linh; 152–158 Hàm Nghi) và giấy phép kinh doanh do Sở KH-ĐT Đà Nẵng cấp. ([Phi Long](https://philong.com.vn/))
- **Đà Com:** HTML ghi địa chỉ ở Hòa Xuân và Hải Châu, Đà Nẵng. ([Đà Com](https://maytinhdanang.vn/))

**Đánh giá và cam kết**
- **Nguyễn Công PC:** có mục "Đánh giá từ khách hàng về Nguyễn Công" và kênh YouTube. ([Nguyễn Công](https://nguyencongpc.vn/))
- **Overclockers UK:** "4.7 / 29,000+ TrustPilot", "4.8 / 17,000+ Google reviews", "27+ Years". Có địa chỉ và giờ nhận hàng tại trụ sở. ([OcUK PDP](https://www.overclockers.co.uk/asus-radeon-rx-9070-xt-prime-oc-16gb-gddr6-pci-express-graphics-card/GRA-ASU-04155.html))
- **Logitech G:** ngay trong lưới sản phẩm có dải "Free shipping… 30-day money back…". ([Logitech G](https://www.logitechg.com/en-us/products/gaming-mice.html))

**Dữ liệu cấu trúc (Google)**
- Merchant listing bắt buộc có `name`, `image`, `offers` (`price` lớn hơn 0, `priceCurrency` theo ISO 4217). Nên có `availability`, `shippingDetails`, `hasMerchantReturnPolicy`, `aggregateRating`. ([Google](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing))
- Dữ liệu cấu trúc phải đúng với nội dung khách nhìn thấy. Không đánh dấu nội dung bị ẩn hay đánh giá giả. ([Google](https://developers.google.com/search/docs/appearance/structured-data/sd-policies))

### 3.9 Chat, Zalo, hotline

- **An Phát:** hộp nổi "Tư vấn Zalo (8h30-21h) / Chat Facebook (8h30-21h)", thêm nút "So sánh (0)". ([An Phát](https://www.anphatpc.com.vn/))
- **Nguyễn Công PC:** "Chat Zalo (8h-22h30)" và "Chat Facebook (8h-22h30)". ([Nguyễn Công](https://nguyencongpc.vn/))
- **HACOM:**
  - "Chat Zalo 3 bộ phận": Khách hàng cá nhân / Khách hàng doanh nghiệp / Bảo hành & hỗ trợ.
  - Thêm Chat Facebook và 1900.1903 (8h–21h).
  - ([HACOM](https://hacom.vn/))
- **Phong Vũ:** 3 nút nổi: 1800 6867, Zalo, "Chat với tư vấn viên". ([Phong Vũ](https://phongvu.vn/))
- **GearVN:** bong bóng "Bạn cần hỗ trợ gì?", nút Zalo, và một khung video LIVE nổi. ([GearVN PDP](https://gearvn.com/products/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6))
- **Đà Com:** 2 nút tròn nổi: Zalo và gọi điện. ([Đà Com](https://maytinhdanang.vn/))
- **ASUS VN:**
  - Một nút chat nổi góc dưới phải, rộng 60px, cách đáy 64px.
  - Zalo chỉ nằm trong footer.
  - ([ASUS CSS](https://www.asus.com/_nuxt/onlineChat-BxNP8UC91214.css))
- **Màu Zalo:** `#0068FF`, thấy trong HTML và CSS của zalo.me. ([zalo.me](https://zalo.me/))

### 3.10 Mobile (suy ra từ HTML tải với User-Agent iPhone)

- **Thế Giới Di Động:** trang sản phẩm có thanh cố định ở đáy: "Tạm tính 21.290.000 đ | Mua ngay | Trả chậm 0%". ([TGDĐ PDP](https://www.thegioididong.com/laptop/hp-240r-g10-core-5-120u-c3ru7at))
- **CellphoneS:**
  - Thanh điều hướng đáy: Trang chủ / Danh mục / Cửa hàng / Thông báo / Tài khoản.
  - Thêm một khung hành động cố định ở đáy ("Liên hệ để báo giá", "Chat trên Zalo").
  - ([CellphoneS PDP](https://cellphones.com.vn/laptop-asus-vivobook-14-x1404va-nk394w.html))
- **An Phát:** thanh đáy: Trang chủ / Danh mục / Flash sale / Build PC / Giỏ hàng. ([An Phát PDP](https://www.anphatpc.com.vn/vga-asus-dual-rtx-5060-8gb-gddr7-oc-dual-rtx5060-o8g.html))
- **Bản máy tính:** An Phát đặt `min-width:1280px` cho body, Nguyễn Công đặt `min-width:1220px`. **(Suy ra)** Họ làm bản mobile riêng, không responsive. ([CSS An Phát](https://www.anphatpc.com.vn/template/2024/script/web_pc_2020.css), [CSS Nguyễn Công](https://nguyencongpc.vn/static/assets/nguyencong_2023/script/style_pc.css))
- **Baymard:** trên mobile không nên tự chạy carousel. Chữ trên slide nên là chữ HTML, không nên là chữ nằm trong ảnh. ([Baymard](https://baymard.com/blog/homepage-carousel))

### 3.11 Phong cách thị giác

- **Cỡ chữ nền:** HACOM và Phúc Anh dùng 13px. Phong Vũ, An Phát, Thế Giới Di Động, TNC dùng 14px. GearVN và CellphoneS dùng 16px. Các chuỗi Việt Nam phần lớn dày đặc thông tin.
- **Font:** Inter phổ biến nhất (GearVN, HACOM, CellphoneS, Thế Giới Di Động, Nguyễn Công). Tiếp theo là Roboto (Phong Vũ, An Phát, Dell). TNC chọn Chakra Petch để có chất gaming.
- **Màu nhấn:** gần như chia hai phe, đỏ (GearVN, HACOM, CellphoneS, Phi Long, Đà Com) và xanh dương (Phong Vũ, An Phát, Phúc Anh, TNC, Dell, ASUS). Các site khác biệt: Thế Giới Di Động màu vàng, Memoryzone màu xanh lá.
- **Header:** các trang hãng (Dell, ASUS, Lenovo) dùng header trắng với viền xám 1–2px. Đây là cách giữ sáng toàn bộ mà vẫn tách rõ header.

---

## 4. Những gì web mình nên học

Đều làm được với một chủ cửa hàng và không cần đội vận hành.

### Bắt buộc có

1. **Khung trang sáng toàn bộ.**
   - Header trắng có viền 1px. Thân trang trắng, xen các khối nền xám nhạt. Footer nền xám nhạt.
   - Bỏ "khu Gaming nền tối" trong [design-plan.md](design-plan.md) mục 3.1/5. Thay bằng khối nền màu nhạt và ảnh gear lớn.
   - Căn cứ: Dell, ASUS, Lenovo header trắng; Phong Vũ và Thế Giới Di Động sáng toàn trang; Logitech G để trang danh sách chuột chủ yếu sáng (mục 2).
2. **Zalo và điện thoại có mặt ở mọi trang, ghi giờ làm việc.**
   - Desktop: nút "Zalo tư vấn" trên header và một nút Zalo nổi góc dưới phải.
   - Mobile: đưa vào thanh đáy.
   - Chỉ cần một kênh, dẫn thẳng đến chủ cửa hàng. Không cần chia bộ phận như HACOM.
   - Căn cứ: các nút nổi có ghi giờ ở An Phát, Nguyễn Công, HACOM, Phong Vũ (mục 3.9).
3. **Thẻ sản phẩm có đủ 5 thứ Baymard đề xuất, cộng một dòng thông số.**
   - Ví dụ dòng thông số: `RTX 5060 · 8GB · 145W` hoặc `i5-13420H · 16GB · 512GB`.
   - Có trạng thái hàng bằng chữ. Tối đa 2 nhãn.
   - Căn cứ: GearVN, Thế Giới Di Động, Overclockers UK, Baymard (mục 3.3).
4. **Bộ lọc theo thói quen khách Việt.**
   - Khoảng giá theo "triệu" kèm ô tự nhập. Nhóm "Nhu cầu". Nút "Còn hàng". Mỗi lựa chọn có số đếm.
   - Chip hiện các lọc đang chọn. Trên mobile mở bằng ngăn kéo có nút "Xem N sản phẩm".
   - Căn cứ: HACOM, GearVN, ASUS VN, Baymard (mục 3.4).
5. **Khối giá trên trang sản phẩm rõ ràng.**
   - Ghi giá bán, giá gốc, "Giá đã gồm VAT", "Bảo hành N tháng", "Còn hàng tại cửa hàng".
   - Thêm 3–5 thông số chính, trong đó có **thông số lắp vừa**: công suất nguồn khuyến nghị, chiều dài VGA (mm).
   - Căn cứ: HACOM, An Phát, Newegg, Overclockers UK (mục 3.5).
6. **Khối dịch vụ ngay cạnh nút mua.**
   - Nội dung: "Giao và lắp đặt tận nơi trong nội thành Đà Nẵng", đổi trả, bảo hành tại cửa hàng.
   - Căn cứ: khối "Dịch vụ VIP" của GearVN, khối "cam kết" của Thế Giới Di Động (mục 3.5).
7. **Đặt hàng một trang, không bắt đăng nhập.**
   - Ô tên và SĐT bắt buộc. Địa chỉ gói gọn trong một mục mở thêm. Hiện tổng tiền trước khi bấm đặt.
   - Căn cứ: Thế Giới Di Động làm được; Phong Vũ bắt đăng nhập; Baymard ghi 18% bỏ đơn vì bị bắt tạo tài khoản (mục 3.7).
8. **Tín hiệu tin cậy thật.**
   - Địa chỉ, giờ mở cửa, bản đồ. Ảnh thật của chủ và thợ. Đánh giá Google thật. Tên pháp lý, MST, giấy phép ở footer.
   - Căn cứ: Phi Long, Thế Giới Di Động, Overclockers UK (mục 3.8).
9. **Dữ liệu Product và Offer khớp với giá đang hiện.**
   - Dùng `priceCurrency: VND` và `price > 0`. Sản phẩm "Liên hệ báo giá" thì không gắn Offer.
   - Căn cứ: tài liệu Google (mục 3.8).
10. **Tìm kiếm gợi ý ngay khi gõ, có ảnh và giá, hiểu chữ không dấu.**
    - Căn cứ: GearVN (mục 3.1).

### Nên có

1. **Build PC bản nhẹ.**
   - 3–4 cấu hình dựng sẵn theo ngân sách và nhu cầu.
   - Danh sách linh kiện để khách tự chọn, có tổng tiền.
   - Nút chính là **"Gửi cấu hình cho {tên chủ cửa hàng} kiểm tra qua Zalo"**, kèm nút chia sẻ hoặc tải ảnh cấu hình.
   - Không làm bộ máy kiểm tra tương thích tự động.
   - Căn cứ: GearVN, Phong Vũ, Newegg, Dell; GearVN vẫn để lọt bo AM4 khi đã chọn CPU LGA 1700 (mục 3.6).
2. **Dải "Chọn theo nhu cầu"** ở đầu trang Laptop và PC: Văn phòng / Học tập / Gaming / Đồ họa, mỗi mục một câu. Căn cứ: Lenovo, Phong Vũ, HACOM, Đà Com (mục 3.2).
3. **So sánh 2–3 sản phẩm**, dùng bảng đơn giản. Căn cứ: GearVN, Thế Giới Di Động, An Phát, Dell (mục 3.3).
4. **Dòng "Cần tư vấn? Gọi … hoặc nhắn Zalo"** đặt cố định dưới menu. Căn cứ: Dell (mục 3.1).
5. **Cho đặt dù hết hàng.** Nút "Báo khi có hàng", và trạng thái "Đặt trước / Lắp theo yêu cầu" thay vì ẩn sản phẩm. Căn cứ: Logitech G "Notify me", Overclockers UK "Built To Order" (mục 3.3, 3.4).
6. **Tra cứu bảo hành bằng SĐT.** Đã có trong kế hoạch đợt 2. Căn cứ: GearVN "Tra cứu bảo hành", ASUS (mục 3.8).

### Để sau

1. **Tính trả góp từng tháng.** Cần đối tác tài chính. Căn cứ: HACOM (mục 3.5).
2. **Bảng thông số dạng bảng cho RAM, SSD, nguồn.** Ích lợi khi danh mục đã lớn. Căn cứ: Digi-Key, Baymard (mục 3.3, 3.4).
3. **Quiz "Giúp tôi chọn"** 3–4 câu, gửi kết quả qua Zalo. Căn cứ: Logitech G (mục 3.4).
4. **Giá riêng khi mua trọn bộ build PC.** Chỉ làm khi chủ cửa hàng muốn có chính sách giá này. Căn cứ: An Phát, GearVN (mục 3.6).

---

## 5. Những gì không nên học

| Mẫu | Đã thấy ở | Vì sao không hợp |
|---|---|---|
| Pop-up khuyến mãi phủ trang ngay khi vào | Phúc Anh, CellphoneS (cả hai có lớp nền tối mờ); Phi Long (khung nổi "Bạn đánh giá trải nghiệm…") | Che nội dung ngay giây đầu. Tạo thêm lớp nền tối, trái với yêu cầu giao diện sáng. ([Phúc Anh](https://www.phucanh.vn/), [CellphoneS](https://cellphones.com.vn/), [Phi Long](https://philong.com.vn/)) |
| Banner quảng cáo dọc dính hai bên mép | An Phát (2 khối cố định 133×499), Memoryzone, Nguyễn Công (2 khối 150×453) | Cửa hàng nhỏ không có nhiều chương trình như vậy. Banner chiếm chỗ của sản phẩm. ([An Phát](https://www.anphatpc.com.vn/), [Memoryzone](https://memoryzone.com.vn/), [Nguyễn Công](https://nguyencongpc.vn/)) |
| Nhiều carousel trên trang chủ | Đếm bằng JS được 15 phần tử có class carousel/swiper ở An Phát và 15 ở CellphoneS (có thể gồm phần tử lồng nhau) | Baymard: 46% site có carousel gặp lỗi khả dụng. Slide chạy nhanh, nhìn giống quảng cáo, bấm nhầm trên mobile. Nên thay bằng khối tĩnh. ([Baymard](https://baymard.com/blog/homepage-carousel)) |
| Tuyết rơi, hiệu ứng theo mùa phủ toàn màn hình | Phúc Anh (`snow-plugin.js`, nền body `wall.jpg`, canvas); Phi Long (canvas cố định phủ toàn màn hình, đồ trang trí tuyết) | Gây rối mắt và tốn tài nguyên trên máy yếu. **(Suy ra)** Khách khó đọc giá. ([Phúc Anh](https://www.phucanh.vn/), [Phi Long](https://philong.com.vn/)) |
| Video livestream nổi đè lên trang sản phẩm | GearVN (khung "LIVE" góc phải trên trang VGA và trang sản phẩm) | Che khối dịch vụ và giá. Cửa hàng nhỏ không có người livestream liên tục. ([GearVN PDP](https://gearvn.com/products/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6)) |
| Số đếm khẩn cấp | GearVN "Đã bán 0/5 suất"; Overclockers UK "20+ Viewed in 24H", "33% claimed", đếm ngược | Cần dữ liệu thật theo thời gian thực. Không hợp với hình ảnh một cửa hàng gia đình đáng tin. ([GearVN](https://gearvn.com/), [OcUK](https://www.overclockers.co.uk/pc-components/graphics-cards)) |
| Bắt đăng nhập trước khi mua | Phong Vũ | Baymard: 18% bỏ đơn vì bị bắt tạo tài khoản. ([Baymard](https://baymard.com/lists/cart-abandonment-rate)) |
| Trang sản phẩm đầy khuyến mãi chồng lên nhau | Phong Vũ (quà, "Chọn 1 trong những khuyến mãi", mã giảm, ưu đãi thẻ, combo) | Khách khó tính ra giá cuối. Baymard: 12% bỏ đơn vì không thấy tổng tiền trước. ([Phong Vũ PDP](https://phongvu.vn/laptop-lenovo-loq-15iph11e-83y8000mvn--s261000722)) |
| Header hoặc footer nền tối | TNC `#29324e`, Phi Long `#000`, footer GearVN `#0a0a0a`, footer HACOM `#0f172a` | Trái với yêu cầu "đừng làm phông tối". Dell, ASUS, Lenovo cho thấy header trắng có viền vẫn tách rõ. |
| Chữ trắng trên màu tươi | HACOM `#ed1b24` (4.39:1), An Phát `#546ce8` (4.48:1) | Dưới mức 4.5:1 của WCAG 1.4.3 cho chữ thường. ([WCAG](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)) |
| Thẻ sản phẩm không có giá, chỉ dẫn đến "Hệ thống đại lý" | ASUS VN | Cửa hàng phải cho thấy giá, hoặc ghi rõ "Liên hệ báo giá". ([ASUS VN](https://www.asus.com/vn/laptops/for-home/all-series/)) |
| Phần trăm giảm có số thập phân | Phong Vũ "-15,01%" | Lỗi nhỏ nhưng trông thiếu chăm chút. Nên làm tròn. ([Phong Vũ laptop](https://phongvu.vn/c/laptop)) |

---

## 6. Gợi ý bảng màu sáng

**Cách tính:** tỷ lệ tương phản tính theo công thức WCAG, (L1 + 0.05) / (L2 + 0.05), với độ sáng tương đối sRGB ([WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)).

**Ngưỡng:**
- Chữ thường cần ≥ 4.5:1. Chữ lớn (≥ 24px, hoặc ≥ 18.5px đậm) cần ≥ 3:1.
- Viền ô nhập cần ≥ 3:1 so với nền ([WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)).

Cả 3 bảng đều không có nền tối. "Khu Gaming" dùng nền nhạt có ánh màu.

### Bảng A: Trắng và xanh tin cậy

Lấy cảm hứng từ Phong Vũ `#1435c3`, Dell `#0672CB`, ASUS `#006CE1`, TNC `#146cda`.

| Vai trò | Mã | Tương phản |
|---|---|---|
| Nền trang | `#ffffff` | — |
| Nền khối phụ | `#f5f7fb` | — |
| Nền khối nhấn (thay khu Gaming tối) | `#eef3ff` | chữ chính 14.16:1, link 6.03:1 |
| Chữ chính | `#1b2333` | 15.73:1 trên trắng; 14.67:1 trên `#f5f7fb` |
| Chữ phụ | `#5a6478` | 5.95:1 trên trắng; 5.55:1 trên `#f5f7fb` |
| Nút chính (chữ trắng) | `#1d4ed8` | 6.70:1 |
| Link | `#1d4ed8` | 6.70:1 |
| Giá bán | `#c8102e` | 5.88:1 |
| Còn hàng | `#0f7d45` | 5.20:1 |
| Viền ô nhập | `#7b8496` | 3.76:1 trên trắng; 3.51:1 trên `#f5f7fb` |
| Nút Zalo (chữ trắng) | `#0068FF` | 4.75:1 |

### Bảng B: Trắng và đỏ cửa hàng

Lấy cảm hứng từ GearVN `#c10007`, CellphoneS `#d70018`, HACOM `#ed1b24`. Đỏ được làm đậm hơn để đạt chuẩn với chữ trắng.

| Vai trò | Mã | Tương phản |
|---|---|---|
| Nền trang | `#ffffff` | — |
| Nền khối phụ | `#f6f6f6` | — |
| Nền khối nhấn | `#fef2f2` (giống `--color-surface-red-subtle` của GearVN) | chữ chính 15.91:1, chữ đỏ 5.38:1 |
| Chữ chính | `#1a1a1a` | 17.40:1 trên trắng; 16.10:1 trên `#f6f6f6` |
| Chữ phụ | `#616161` | 6.19:1 trên trắng; 5.73:1 trên `#f6f6f6` |
| Nút chính (chữ trắng) | `#c8102e` | 5.88:1 |
| Giá bán | `#c8102e` | 5.88:1 |
| Link | `#1d4ed8` | 6.70:1 |
| Viền ô nhập | `#808080` | 3.65:1 trên `#f6f6f6` |

**Lưu ý:** đỏ là màu của đa số đối thủ, nên bảng B ít khác biệt nhất.

### Bảng C: Navy và cam (giữ hướng A đã chọn, bỏ khu tối)

Lấy cảm hứng từ token hướng A trong [design-plan.md](design-plan.md), Newegg (nhấn cam) và Thế Giới Di Động (chữ tối trên nền màu tươi).

| Vai trò | Mã | Tương phản |
|---|---|---|
| Nền trang | `#ffffff` | — |
| Nền khối phụ | `#f4f4f2` | — |
| Nền khối nhấn (thay `#0e1526`) | `#fff4e6` | chữ chính 12.80:1; cam đậm 4.92:1 |
| Chữ chính, giá | `#1f2b4d` | 13.90:1 trên trắng; 12.62:1 trên `#f4f4f2` |
| Chữ phụ | `#5b6478` | 5.93:1 trên trắng; 5.39:1 trên `#f4f4f2` |
| Nút chính | nền `#f7941d`, **chữ `#1f2b4d`** | 6.09:1 |
| Link, chữ cam | `#a85400` | 5.34:1 |
| Giá giảm (nếu muốn màu đỏ) | `#b42318` | 6.57:1 |
| Viền ô nhập | `#7b8496` | 3.42:1 trên `#f4f4f2` |

**Lưu ý:**
- **Chữ trắng** trên cam `#f7941d` chỉ đạt 2.28:1. **Không dùng.**
- Mép nút cam so với nền trắng cũng chỉ 2.28:1. Nút vẫn nhận ra được nhờ chữ navy. Nếu muốn mép nút rõ hơn, thêm viền `#a85400`.
- Ô nhập giá ở bộ lọc (`FilterPanel.module.css:115`) và ô nhập ở trang tạo đơn nhanh (`QuickOrder.module.css`) đang dùng viền `--c-border` `#e3e4e8`, chỉ đạt 1.27:1 trên trắng. Ô nhập cần viền ≥ 3:1, nên đổi sang `#7b8496` (3.76:1). Ô nhập ở trang đặt hàng dùng `--c-muted` nên đã đạt. (Sửa ngày 18/12: bản đầu ghi nhầm một mã `#8a93a6` không có trong code.)

### Khuyến nghị

**Chọn bảng C.**
- Bảng C giữ nhận diện đã chốt (navy và cam), chỉ đổi khu Gaming sang nền `#fff4e6` và footer sang nền sáng.
- Cam cũng khác hẳn hai phe đỏ và xanh dương của đối thủ (mục 3.11).
- Nếu muốn an toàn và quen mắt hơn, chọn bảng A.

---

## 7. Nguồn

**Đối thủ Việt Nam**
- https://gearvn.com/
- https://gearvn.com/_next/static/chunks/0ni2tc_vkct7i.css
- https://gearvn.com/collections/vga-card-man-hinh
- https://gearvn.com/products/card-man-hinh-sparkle-intel-arc-b580-twinstar-oc-12gb-gddr6
- https://gearvn.com/pages/build-pc
- https://phongvu.vn/
- https://shopfront-cdn.tekoapis.com/_next/static/css/de0a2f46d553deee.css
- https://phongvu.vn/c/laptop
- https://phongvu.vn/laptop-lenovo-loq-15iph11e-83y8000mvn--s261000722
- https://phongvu.vn/buildpc
- https://www.anphatpc.com.vn/
- https://www.anphatpc.com.vn/template/2024/script/web_pc_2020.css
- https://www.anphatpc.com.vn/vga-card-man-hinh.html
- https://www.anphatpc.com.vn/vga-gia-shock-build-pc.html
- https://www.anphatpc.com.vn/vga-asus-dual-rtx-5060-8gb-gddr7-oc-dual-rtx5060-o8g.html
- https://hacom.vn/
- https://hacom.vn/vga-card-man-hinh
- https://hacom.vn/card-man-hinh-asus-rog-astral-geforce-rtx-5090-32gb-oc-gddr7-edition-20-vgas0867
- https://www.phucanh.vn/
- https://www.phucanh.vn/template/2019/script/style.css
- https://memoryzone.com.vn/
- https://nguyencongpc.vn/
- https://nguyencongpc.vn/static/assets/nguyencong_2023/script/style_pc.css
- https://tncstore.vn/
- https://cellphones.com.vn/
- https://cellphones.com.vn/next/_next/static/css/0e627ca570bc5a62.css
- https://cellphones.com.vn/laptop-asus-vivobook-14-x1404va-nk394w.html
- https://www.thegioididong.com/laptop
- https://www.thegioididong.com/laptop/hp-240r-g10-core-5-120u-c3ru7at
- https://www.thegioididong.com/gio-hang-hssv

**Cửa hàng ở Đà Nẵng**
- https://philong.com.vn/
- https://maytinhdanang.vn/

**Trang hãng**
- https://www.dell.com/en-us
- https://www.dell.com/en-us/shop/laptops/scr/laptops
- https://www.dell.com/en-us/shop/laptop-computers/spd/dell14d14261
- https://www.lenovo.com/us/en/
- https://www.lenovo.com/us/en/laptops/
- https://www.lenovo.com/etc.clientlibs/lenovo-site/clientlibs/clientlib-aem-base.lc-1becbe73da3d2651e6bbd9422d21bb5f-lc.min.css
- https://ap-ss.static.pub/s/SystemFragment/globalResource/css/globalCss.431ffbc5efc0725e.css
- https://www.asus.com/vn/
- https://www.asus.com/vn/laptops/for-home/all-series/
- https://www.asus.com/_nuxt/entry-Be2l2d9H1214.css
- https://www.asus.com/_nuxt/default-rvxvwDhL1214.css
- https://www.asus.com/_nuxt/onlineChat-BxNP8UC91214.css
- https://www.logitechg.com/en-us
- https://www.logitechg.com/en-us/products/gaming-mice.html
- https://www.logitechg.com/_app/immutable/assets/0.2W5_bOme.css
- https://www.logitech.com/en-us
- https://zalo.me/
- https://zalo-site.zadn.vn/_next/static/css/d2fb14498088c7c9.css

**Tham khảo quốc tế**
- https://www.newegg.com/
- https://www.newegg.com/GPUs-Video-Graphics-Cards/SubCategory/ID-48
- https://www.newegg.com/msi-rtx-5070-ti-16g-gaming-trio-oc-geforce-rtx-5070-ti-16gb-graphics-card-triple-fans/p/N82E16814137931
- https://www.newegg.com/tools/custom-pc-builder
- https://c1.neweggimages.com/WebResource/Themes/WWW/CSS/Home-2d3c93019c.css
- https://c1.neweggimages.com/WebResource/Themes/WWW/CSS/RemoteTemplateHF-1d60d919af.css
- https://www.overclockers.co.uk/
- https://www.overclockers.co.uk/pc-components/graphics-cards
- https://www.overclockers.co.uk/asus-radeon-rx-9070-xt-prime-oc-16gb-gddr6-pci-express-graphics-card/GRA-ASU-04155.html
- https://www.overclockers.co.uk/on/demandware.static/Sites-Overclockers-UK-Site/-/en_GB/v1797559347286/css/global.css
- https://www.digikey.com/en/products/filter/chip-resistor-surface-mount/52
- https://www.digikey.com/en/products/filter/aluminum-electrolytic-capacitors/58
- Bị chặn, không dùng làm căn cứ:
  - https://www.microcenter.com/
  - https://www.bhphotovideo.com/
  - https://www.scan.co.uk/
  - https://pcpartpicker.com/list/
  - https://www.mouser.com/
  - https://vn.msi.com/

**Nghiên cứu và tiêu chuẩn**
- https://baymard.com/lists/cart-abandonment-rate
- https://baymard.com/blog/delayed-account-creation
- https://baymard.com/blog/product-listing-information
- https://baymard.com/blog/how-to-design-applied-filters
- https://baymard.com/blog/homepage-carousel
- https://developers.google.com/search/docs/appearance/structured-data/product
- https://developers.google.com/search/docs/appearance/structured-data/merchant-listing
- https://developers.google.com/search/docs/appearance/structured-data/sd-policies
- https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
- https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
