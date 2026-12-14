# Quốc Khánh Computer: Kế hoạch thiết kế

Ngày 13/12/2026. Dựa trên [spec.md](spec.md). Nguồn tham khảo: skill design-taste-frontend (bố cục, palette, font), ui-ux-pro-max (quy tắc UX và a11y cho e-commerce), emil-design-eng (chuyển động và cảm giác tương tác).

Đã chốt ngày 13/12/2026: **màu hướng A (Navy trên trắng)**, **font IBM Plex Sans + Plex Mono**, **mobile có thanh điều hướng cố định ở đáy**. Bảng so sánh màu: https://claude.ai/artifact/AMC3DpizSLRyqvASviKiW9

---

## 1. Định vị: vì sao khách chọn cửa hàng này

Đối thủ là các chuỗi bán máy tính lớn. Web của họ dày banner, giảm giá nhấp nháy, nhiều nút. Quốc Khánh Computer không thắng bằng số lượng hàng, mà thắng bằng **sự rõ ràng và con người thật**:

1. **Thông tin sạch.** Mỗi sản phẩm có ảnh rõ, giá rõ, tình trạng hàng rõ, thông số đặt trong bảng dễ đọc. Không có pop-up, không có banner chạy.
2. **Người thật tư vấn.** "Hỏi trực tiếp giám đốc qua Zalo" là điểm mạnh nhất, nên phải xuất hiện ở mọi trang sản phẩm. Kèm ảnh thật của ba và đội thợ.
3. **Dịch vụ tại Đà Nẵng.** Giao và lắp đặt tận nơi trong nội thành là sự thật cụ thể nhất, nên đặt ngay trên màn hình đầu.

**Giọng văn:** như người bán hàng tử tế ở quầy. Ngắn, cụ thể, có số liệu. Không dùng "đỉnh cao", "số 1", "giá rẻ nhất".

## 2. Phạm vi áp dụng các skill

- **design-taste-frontend** chỉ dùng cho **trang chủ và các trang giới thiệu** (giới thiệu, cửa hàng, build PC): mỗi màn hình một ý, ảnh thật, hero có chuyển động khi vào trang.
  - Các trang danh mục, chi tiết sản phẩm, giỏ hàng, checkout, quản trị theo **quy ước e-commerce**: mật độ cao hơn, nhiều dữ liệu trên một màn hình. Quy tắc "một section một màn hình" không áp dụng cho các trang này.
  - Skill có quy tắc giấu SĐT và mã số thuế. Quy tắc đó dành cho trang demo. Web thật **bắt buộc hiện** tên công ty, MST, địa chỉ, SĐT theo quy định thương mại điện tử, nên spec thắng.
- **ui-ux-pro-max**: dùng toàn bộ quy tắc a11y, touch, form và hiệu năng. Gợi ý của skill này (nền xanh lá, font Rubik) **bị loại**, vì Rubik không có bộ ký tự tiếng Việt và nền xanh lá không hợp hình ảnh đáng tin.
- **emil-design-eng**: dùng cho mọi tương tác (nút, giỏ hàng, tìm kiếm, bộ lọc, thông báo).

## 3. Hệ thống thị giác

### 3.1 Màu sắc: ĐÃ CHỌN HƯỚNG A

Ba hướng do design-taste chia cho ngành bán lẻ. Hướng nào cũng có **chế độ tối cho khu Gaming**.

| Hướng | Nền | Bề mặt | Chữ | Màu nhấn | Cảm giác |
|---|---|---|---|---|---|
| **A. Navy trên trắng** | `#ffffff` | `#f4f4f2` | `#1f2b4d` | `#f7941d` (cam) | Rõ ràng, đáng tin, kiểu cửa hàng công nghệ. Cam dùng cho nút mua và giá. |
| B. Giấy ấm và gỗ óc chó | `#f7f3ec` | `#ede6da` | `#2a2622` | `#7a4a2c` (nâu) | Kiểu cửa hàng boutique, ấm áp, khác hẳn đối thủ. Nhưng ít "công nghệ". |
| C. Xám hồng và xanh lá | `#ebe5e3` | `#e1dad7` | `#2b2622` | `#0f7d45` (xanh lá) | Dịu, tươi. Xanh lá gợi "còn hàng", "uy tín". |

**Đã chọn: A.** Token chi tiết ở mục 3.4.
- Navy cho cảm giác đáng tin, hợp với khách sỉ và khách văn phòng.
- Cam là màu nhấn dễ thấy nhất cho nút mua hàng.
- Khu Gaming dùng nền navy rất đậm `#0e1526` với cùng màu cam, nên hai khu vẫn là một thương hiệu.
- Màu cam trên nền trắng cần kiểm tra độ tương phản. Chữ trên nút cam dùng màu navy, không dùng trắng.

**Màu trạng thái** (luôn đi kèm chữ, không chỉ dựa vào màu):

| Trạng thái | Mã màu |
|---|---|
| Còn hàng | `#0f7d45` |
| Đặt trước | `#b45309` |
| Hết hàng | `#6b7280` |
| Lỗi | `#dc2626` |

**Cấm:** tím, gradient tím, neon tràn lan.

### 3.2 Chữ: ĐÃ CHỌN IBM Plex Sans + Plex Mono

Cả 3 font dưới đây đều có trên Google Fonts và **đã kiểm tra có bộ ký tự tiếng Việt**.

| Cặp font | Tính cách |
|---|---|
| **IBM Plex Sans + Plex Mono** (đề xuất) | Kỹ thuật, nghiêm túc, đáng tin. Bản Mono hợp với bảng thông số và mã sản phẩm. |
| Manrope + JetBrains Mono | Hình học, thân thiện, số rất dễ đọc. |
| Geist + Geist Mono | Hiện đại, tối giản, giống trang của các hãng phần mềm. |

**Quy tắc chữ:**
- Tiêu đề weight 500, nội dung 400, nút và nhãn 500. Viết hoa kiểu câu thường.
- Nội dung tối thiểu 16px, line-height 1.5–1.6.
- **Giá dùng số tabular** (`font-variant-numeric: tabular-nums`) theo định dạng `12.490.000₫`. Giá gốc gạch ngang dùng màu xám và cỡ nhỏ hơn.

### 3.4 Token màu hướng A (dùng chung với bảng so sánh)

| Token | Sáng | Khu Gaming (tối) |
|---|---|---|
| Nền | `#ffffff` | `#0e1526` |
| Bề mặt | `#f4f4f2` | `#18223a` |
| Chữ | `#1f2b4d` | `#f2f4f8` |
| Chữ phụ | `#5b6478` | `#a9b1c4` |
| Viền | `#e3e4e8` | — |
| Nhấn (nền nút, nhãn, số trên giỏ) | `#f7941d` | `#f7941d` |
| Chữ trên nền nhấn | `#1f2b4d` | `#0e1526` |
| Giá | `#1f2b4d` | `#f2f4f8` |
| Cam đậm (chữ "Computer" trên logo, link nhấn) | `#a85400` | — |

Cam `#f7941d` **không dùng làm màu chữ trên nền trắng**, vì độ tương phản không đủ.

### 3.3 Các token khác

| Token | Giá trị |
|---|---|
| Bo góc | `soft`: thẻ 12px, nút 10px, ô nhập 8px |
| Khoảng cách | Hệ 4/8: 4, 8, 12, 16, 24, 32, 48, 64, 96 |
| Độ nổi | Một thang bóng 3 mức. Thẻ sản phẩm chỉ có viền mảnh, khi hover mới hiện bóng. |
| Icon | **Phosphor**: một bộ, một độ dày nét. Logo hãng (Logitech, ASUS…) dùng file chính thức, giữ nguyên màu. |
| Breakpoint | 390 / 768 / 1024 / 1440. Thiết kế từ mobile trước. |
| Chiều rộng nội dung | Tối đa 1280px, mép trái và mép phải bằng nhau. |

## 4. Sơ đồ trang

| Trang | URL | Ghi chú |
|---|---|---|
| Trang chủ | `/` | Xem mục 5 |
| Danh mục | `/laptop`, `/linh-kien/vga`… | Bộ lọc đồng bộ với URL để chia sẻ link được |
| Chi tiết sản phẩm | `/san-pham/<slug>` | Xem mục 6.3 |
| Tìm kiếm | `/tim-kiem?q=` | Gợi ý ngay khi gõ trong header |
| Giỏ hàng | ngăn kéo bên phải + `/gio-hang` | |
| Đặt hàng | `/dat-hang` | Chỉ một trang |
| Đặt hàng thành công | `/dat-hang/<mã>` | Có VietQR và nút chuyển sang Zalo |
| Tra đơn | `/tra-don` | Nhập SĐT + mã đơn |
| Build PC | `/build-pc` | Cấu hình dựng sẵn + form nhờ build |
| PC Gaming, Gear gaming | trong danh mục | **Giao diện tối** |
| Góc tư vấn | `/tu-van`, `/tu-van/<slug>` | |
| Về chúng tôi, Cửa hàng | `/gioi-thieu` | Ảnh thật của ba, đội thợ, cửa hàng |
| Chính sách | `/chinh-sach/<bao-hanh\|doi-tra\|giao-hang\|bao-mat>` | |
| Tra cứu bảo hành | `/bao-hanh` | Làm ở đợt 2 |
| Quản trị | `/admin` | Mục 8 |

## 5. Trang chủ: từng màn hình (1440×900)

Mỗi section cao 1 màn hình, chuyển động chỉ dùng ở hero và một khoảnh khắc.

1. **Hero (1 màn hình)**
   - h1 gọi đúng hàng hóa và nơi bán, ví dụ *"Laptop, PC và linh kiện tại Đà Nẵng: giao và lắp đặt tận nơi"*.
   - Một sự thật cụ thể: giao và lắp đặt trong nội thành.
   - Ô tìm kiếm lớn là hành động chính. Nút thứ hai: "Hỏi {tên chủ cửa hàng} qua Zalo".
   - Hình: ảnh thật quầy cửa hàng hoặc bàn lắp ráp. Chưa có ảnh thật thì dùng ảnh thay thế cùng loại, ghi rõ trong báo cáo.
   - Hero xuất hiện một lần khi vào trang.
2. **6 danh mục (1 màn hình):** lưới 6 ô, mỗi ô một ảnh sản phẩm thật lớn kèm tên danh mục. Hover thì ảnh phóng nhẹ 1.02.
3. **Bán chạy và hàng mới (1–2 màn hình):** lưới 8 thẻ sản phẩm, có tab "Bán chạy / Mới về". **Không dùng carousel tự chạy.**
4. **PC dựng sẵn theo ngân sách (1 màn hình):** 4 mức 10, 15, 20, 30 triệu, mỗi mức một ảnh máy và 3 thông số chính. Kèm nút "Nhờ build theo ngân sách".
5. **Khu Gaming (1 màn hình, nền tối):** gear và PC gaming. Đây là **khoảnh khắc** duy nhất của trang: ảnh gear lớn xuất hiện dần khi section vào màn hình. Không dùng shader hay neon.
6. **Người bán và dịch vụ (1 màn hình):** ảnh thật của ba và đội thợ. Kèm 3 cam kết có số liệu cụ thể (thời gian bảo hành, giao trong ngày ở nội thành, lắp đặt tận nơi) và nút Zalo.
7. **Cửa hàng (1 màn hình):** ảnh mặt tiền, địa chỉ, giờ mở cửa, nút "Chỉ đường".
8. **Góc tư vấn (1 màn hình):** 3 bài mới nhất.
9. **Footer:** tên pháp lý, MST, địa chỉ, SĐT, link chính sách, logo "Đã thông báo Bộ Công Thương", dòng ghi nguồn ảnh.

## 6. Thành phần và luồng chính

### 6.1 Header và điều hướng

**Desktop:**
- Header gồm logo, **ô tìm kiếm ở giữa** (phím tắt `/`), nút "Zalo tư vấn", biểu tượng giỏ có số lượng.
- Hàng dưới là 6 danh mục. Mỗi danh mục mở **mega menu** với các nhóm con và hãng nổi bật.
- Header cố định khi cuộn và thu gọn còn 56px.

**Mobile:**
- Header gồm logo, nút tìm kiếm, nút giỏ.
- **Thanh dưới cố định 4 mục:** Danh mục, Tìm kiếm, Zalo, Giỏ hàng. Chừa khoảng an toàn cho thanh cử chỉ của điện thoại. (Đã chốt.)

Breadcrumb ở mọi trang sâu từ 2 cấp trở lên.

### 6.2 Thẻ sản phẩm (một kiểu duy nhất cho toàn site)

- Ảnh vuông nền trắng, giữ chỗ trước tỷ lệ 1:1 để không bị nhảy bố cục.
- Nhãn `-15%`, `Mới`, `Hot` ở góc trên trái, tối đa 2 nhãn.
- Tên sản phẩm tối đa 2 dòng. Dòng thông số rút gọn dùng font Mono, ví dụ `i5-13420H · 16GB · 512GB`.
- Giá bán đậm, giá gốc gạch ngang. Sản phẩm "Liên hệ" thì hiện chữ "Liên hệ báo giá".
- Trạng thái hàng: chấm màu kèm chữ.
- Nút "Thêm vào giỏ" chỉ có icon nhưng có `aria-label`, vùng bấm 44px.
- Hover (chỉ với chuột): thẻ nhấc lên 2px, ảnh phóng 1.03.

### 6.3 Trang chi tiết sản phẩm

**Desktop chia 2 cột:**
- **Bên trái:** thư viện ảnh (ảnh lớn kèm dải ảnh nhỏ). Bấm ảnh để phóng to, đóng bằng Esc.
- **Bên phải:**
  - Tên, mã sản phẩm, hãng.
  - Giá, trạng thái hàng.
  - 3–5 thông số chính.
  - Bảo hành bao lâu.
  - **Nút chính "Thêm vào giỏ"** và **nút phụ "Hỏi {tên chủ cửa hàng} qua Zalo"**. Bấm nút phụ thì web sao chép tên, giá, link rồi mở Zalo, kèm thông báo "Đã sao chép, dán vào Zalo để gửi".
  - Khối nhỏ: giao và lắp đặt tận nơi ở Đà Nẵng, trả góp (ẩn theo cờ cấu hình), đổi trả.

**Phía dưới:**
- Bảng thông số đầy đủ, đánh màu xen kẽ hàng, cột trái dùng font Mono.
- Mô tả, sản phẩm liên quan, "thường mua kèm".
- Có schema.org Product để hiện giá và tình trạng hàng trên Google.

**Mobile:** thanh dưới cố định thay bằng 2 nút **Zalo** và **Thêm vào giỏ**.

### 6.4 Trang danh mục và bộ lọc

**Desktop:**
- Cột trái là bộ lọc, chia nhóm, nhóm nào cũng thu gọn được.
- Bộ lọc giá có thanh trượt và 2 ô nhập số. Thanh trượt luôn có ô nhập thay thế.
- Phía trên kết quả: các lọc đang chọn dạng chip có thể xóa, số kết quả, sắp xếp (bán chạy, giá tăng, giá giảm, mới).

**Mobile:** nút "Lọc (3)" mở **bottom sheet**. Nút "Xem 24 sản phẩm" luôn hiện số kết quả mới.

**Chung:**
- Bộ lọc lưu trong URL. Bấm back quay lại đúng trạng thái lọc và vị trí cuộn.
- Không có kết quả thì hiện trạng thái trống với nút "Xóa bớt bộ lọc" và nút "Hỏi {tên chủ cửa hàng} qua Zalo".

### 6.5 Giỏ hàng, đặt hàng, chuyển sang Zalo

1. **Thêm vào giỏ:** không mở ngăn kéo. Số trên icon giỏ nảy nhẹ, hiện thông báo dạng toast *"Đã thêm Chuột G304 · Xem giỏ"*. Khách xem được tiếp mà không bị ngắt.
2. **Ngăn kéo giỏ hàng (bên phải; mobile thì trượt từ dưới lên):** danh sách hàng, nút +/− số lượng, tạm tính, nút **"Đặt hàng"**.
3. **Trang `/dat-hang`, chỉ một trang:**
   - Ô **Tên** và **SĐT** (`type=tel`, `autocomplete`). Địa chỉ và ghi chú thu gọn trong "Thêm địa chỉ giao hàng".
   - Chọn COD hoặc chuyển khoản dạng 2 thẻ lớn.
   - Lỗi hiện ngay dưới ô nhập, kiểm tra khi rời ô, không kiểm tra theo từng phím gõ.
   - Nút gửi có trạng thái đang xử lý và bị khóa trong lúc gửi để tránh đặt trùng đơn.
4. **Trang đặt hàng thành công:**
   - Mã đơn lớn.
   - Nếu chọn chuyển khoản thì hiện **VietQR** có sẵn số tiền và nội dung là mã đơn.
   - **Nút chính "Gửi đơn cho cửa hàng qua Zalo"**: sao chép nội dung đơn rồi mở `zalo.me/<sđt>`, nút chuyển trạng thái "Đã sao chép ✓".
   - Dòng phụ: *"Cửa hàng sẽ gọi lại xác nhận trong giờ làm việc"*.

### 6.6 Tìm kiếm

- Popover ngay dưới ô tìm kiếm, gõ đến đâu ra kết quả đến đó.
- Kết quả gồm tối đa 6 sản phẩm (ảnh nhỏ, tên, giá) và các danh mục khớp. Có từ khóa gần đây và từ khóa gợi ý.
- Không cần gõ dấu, chấp nhận gõ sai nhẹ.
- Điều khiển đầy đủ bằng bàn phím: mũi tên, Enter, Esc.
- **Mở bằng phím `/` thì không có hiệu ứng**, vì đây là thao tác lặp lại nhiều lần.

## 7. Chuyển động (emil-design-eng)

**Token:**

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
```

| Thành phần | Chuyển động |
|---|---|
| Nút | `:active` thu nhỏ 0.97, 160ms ease-out |
| Thẻ sản phẩm (hover) | nhấc lên 2px, ảnh phóng 1.03, 200ms. Chỉ áp dụng trong `@media (hover:hover) and (pointer:fine)` |
| Mega menu, dropdown | 180ms, opacity + scale 0.97, xuất phát từ vị trí nút bấm. Hiện ngay khi chuyển giữa các danh mục |
| Popover tìm kiếm | 150ms. Mở bằng phím tắt thì 0ms |
| Ngăn kéo giỏ, bottom sheet | 300–400ms `--ease-drawer`. Đóng nhanh hơn mở. Mobile vuốt xuống để đóng, có tính vận tốc |
| Toast | thư viện Sonner, 400ms, tạm dừng đếm giờ khi tab bị ẩn |
| Số trên icon giỏ | scale 1 → 1.15 → 1, 250ms |
| Đổi bộ lọc | kết quả mờ dần sang kết quả mới 150ms, có skeleton giữ chỗ. Không xếp hàng hiện lần lượt từng thẻ |
| Hero trang chủ | xuất hiện một lần khi vào trang |
| Khu Gaming | khoảnh khắc ảnh xuất hiện dần, chỉ trong section đó |

- **Không có:** hiệu ứng hiện dần từng thẻ khi cuộn, parallax chữ, carousel tự chạy, hiệu ứng ảnh "bay" vào giỏ.
- `prefers-reduced-motion`: bỏ mọi chuyển động vị trí, chỉ giữ hiệu ứng mờ.
- Chỉ animate `transform` và `opacity`.

## 8. Giao diện quản trị

- Dùng Payload admin, đổi màu theo thương hiệu. Mật độ cao, ưu tiên bảng và form.
- **Dashboard:** 4 khối theo spec. Biểu đồ doanh thu dạng đường, có bảng dữ liệu thay thế.
- **"Tạo đơn nhanh":** màn hình riêng tối ưu cho điện thoại. Ô tìm sản phẩm lớn, nút +/− số lượng, lưu bằng 1 nút. Mục tiêu dưới 30 giây một đơn.
- **Đổi trạng thái đơn:** một nút "Chuyển sang <trạng thái tiếp>". Hủy đơn cần xác nhận và có màu đỏ, đặt tách xa nút chính.
- **Bảng tồn kho:** lọc nhanh "Sắp hết / Hết". Sửa số lượng ngay trong bảng nhưng phải ghi lý do.

## 9. Tiêu chuẩn chất lượng (trước khi ra mắt)

- **Tương phản:** chữ 4.5:1. Icon và viền điều khiển 3:1. Kiểm tra cả nền sáng lẫn khu tối.
- **Vùng chạm:** tối thiểu 44px, cách nhau tối thiểu 8px.
- **Bàn phím:** có focus ring rõ, không bị header che. Có skip link. Thứ tự Tab theo thứ tự nhìn.
- **Ảnh:** AVIF/WebP qua `next/image`, khai báo kích thước. Ảnh dưới màn hình đầu tải lười.
- **Mục tiêu hiệu năng trên 4G:** LCP dưới 2.5 giây, CLS dưới 0.1, INP dưới 200ms.
- **Kiểm tra ở các độ rộng:** 320, 390, 768, 1024, 1440.
- Danh sách quá 50 sản phẩm thì phân trang. Không dùng cuộn vô hạn, để nút back hoạt động đúng.

## 10. Tài sản cần chuẩn bị

| Tài sản | Ai làm | Khi nào |
|---|---|---|
| Logo theo màu và font đã chọn | Bạn | Sau khi chốt mục 3 |
| Ảnh thật: ba, 2 thợ, quầy, mặt tiền, bàn lắp ráp (khoảng 10–15 ảnh, ngang, đủ sáng) | Bạn chụp bằng điện thoại | Trước khi dựng trang chủ |
| Ảnh sản phẩm từ hãng (300 mã mẫu) | Bạn gom, mình xử lý và tải lên hàng loạt | Đợt 1 |
| SĐT Zalo của ba, địa chỉ, giờ mở cửa, MST, nội dung chính sách bảo hành | Bạn/kế toán | Trước khi ra mắt |

Chưa có ảnh thật thì dùng ảnh thay thế cùng loại, ghi rõ trong danh sách để thay sau.
