# Quốc Khánh Computer: Kế hoạch thiết kế lại UI/UX (bản 2, sáng hơn)

Ngày 18/12/2026. Bản này **thay phần màu, chữ và các thành phần** trong [design-plan.md](design-plan.md) khi được duyệt. Mọi chỗ nói về "khu Gaming nền tối" trong design-plan.md (mục 3.1, 3.4, 4, 5) hết hiệu lực. Sơ đồ trang, luồng đặt hàng và Zalo trong design-plan.md giữ nguyên.

Nguồn: ảnh chụp site hiện tại (bản build trên máy, 18/12), mã trong `web/src`, nghiên cứu đối thủ [competitor-research.md](competitor-research.md), và 3 skill: ui-ux-pro-max (a11y, độ tương phản, quy tắc e-commerce), design-taste-frontend (bố cục, ảnh thật, một hệ thống), emil-design-eng (chuyển động, cảm giác bấm).

**Yêu cầu của chủ:** màu sáng hơn, không dùng phông nền tối.

---

## 0. Cần chốt trước khi làm

| # | Câu hỏi | Đề xuất |
|---|---|---|
| 1 | Bảng màu sáng nào (mục 3) | Bảng 1 "Cam sáng": giữ navy và cam, bỏ mọi khối tối, thẻ trắng trên canvas nhạt. |
| 2 | Giữ IBM Plex Sans hay đổi sang Be Vietnam Pro | Giữ Plex, chỉ giảm độ đậm (mục 4). Be Vietnam Pro là phương án thay nếu vẫn thấy chữ nặng. |
| 3 | Khu Gaming không còn nền tối, phân biệt bằng gì | Dải màu nhấn nhạt + ảnh gear lớn (mục 5.7). |

---

## 1. Hiện trạng: vì sao site trông tối và nặng

Chụp ở 1440px và 390px trên bản build chạy trên máy. Ảnh sản phẩm thiếu nhiều vì dữ liệu ảnh chưa nhập đủ, nên phần lớn ô ảnh là khung xám. Đó là việc nội dung, nhưng thiết kế mới phải làm cho khung trống trông gọn.

| Vấn đề | Ở đâu | Bằng chứng |
|---|---|---|
| **Cả trang nền navy đậm** ở danh mục Gaming | `/gear`, `/pc/pc-gaming` và mọi danh mục có `theme: 'dark'` | `ThemeSync.tsx` đặt `html[data-theme=dark]`; token `--c-dark-bg: #0e1526`. Ảnh: header, bộ lọc, lưới sản phẩm đều trên nền navy. |
| **Khối navy giữa trang chủ** | Section "Gaming và gear" | `page.tsx:127` và `GamingMoment.tsx` gắn `data-theme="dark"`. |
| **Thẻ và ô trống màu xám đục** | Thẻ sản phẩm, thẻ danh mục, thẻ PC dựng sẵn, ô ảnh trống | Thẻ dùng `--c-surface: #f4f4f2`, ô trống `#f1f1ef`. Cả lưới thành một mảng xám. |
| **Chữ navy đậm và nặng** | Toàn site | Chữ `#1f2b4d` (13,9:1 trên trắng). **58 chỗ `font-weight: 600`**, chỉ 9 chỗ 500, 2 chỗ 400. Tiêu đề, tên sản phẩm, nhãn đều đậm. |
| **Khối navy đặc** | Nút "Tìm" ở hero, chip lọc giá đang chọn, trang hiện tại ở phân trang, chip Inquiry | `background: var(--c-ink)` ở `HeroSearch.module.css:55`, `FilterPanel.module.css:93`, `Inquiry.module.css:31`, `Pagination.module.css:36`. |
| **Cam xuất hiện quá nhiều** | Nút Zalo ở header, nút giỏ trên **mỗi** thẻ, nhãn, nút mua | Một màn trang chủ có tới 9 khối cam (nút Zalo + 8 nút giỏ). Khi màu nhấn ở khắp nơi thì không còn gì nổi bật. |
| **Trang chủ thưa và dài** | Thẻ danh mục 3×2 rất to (1,5 màn hình cho 6 chữ), hero nửa phải trống | Ảnh tile trang chủ. |
| **Viền ô nhập quá mờ** | Ô giá ở bộ lọc, ô nhập trang tạo đơn nhanh | Viền `--c-border #e3e4e8` chỉ 1,27:1 trên trắng; ô nhập cần ≥ 3:1 (WCAG 1.4.11) |
| **Màu viết cứng trong module** | `ProductCard`, `Gallery`, `PrebuiltCard`, `Cart`, trang chủ | `#fff`, `#f1f1ef`, `#9aa0ad`, `#6b7280`, `#1f2b4d` viết thẳng, không qua token. Đổi màu sẽ sót. |

Phần đang tốt, giữ lại: bố cục 2 cột ở trang danh mục và chi tiết, bộ lọc có nhóm thu gọn, chip giá nhanh, trạng thái hàng có chấm kèm chữ, thanh dưới 4 mục trên mobile, breadcrumb, dòng thông số rút gọn bằng font Mono, các token chuyển động (`--ease-out`, `--ease-drawer`).

---

## 2. Hướng mới: sáng, sạch, một điểm nhấn

1. **Chỉ có chế độ sáng.** Không trang nào, section nào dùng nền tối. Gaming khác biệt bằng ảnh và một dải màu nhấn nhạt.
2. **Thẻ trắng trên nền rất nhạt.** Trang danh sách có nền canvas nhạt, thẻ và khung bộ lọc màu trắng có viền mảnh. Trắng nổi lên trên canvas, nên trang sáng hơn mà vẫn tách lớp rõ.
3. **Chữ nhẹ hơn, không nhạt hơn.** Chữ chính vẫn phải ≥ 7:1 để đọc lâu không mỏi (WCAG khuyên ≥ 4,5:1, mình lấy cao hơn cho bảng thông số). Cảm giác "chữ tối" giảm chủ yếu nhờ **bớt độ đậm**: tiêu đề 500–600, nội dung 400, chỉ giá và h1 dùng 600.
4. **Một màu nhấn cho việc mua.** Cam chỉ dành cho nút mua, giá giảm và nhãn khuyến mãi. Các trạng thái "đang chọn" dùng nền nhạt + viền, không dùng khối đặc.
5. **Ảnh thật dẫn dắt.** Ảnh sản phẩm trên nền trắng, ảnh cửa hàng và người thật ở trang chủ. Khung chưa có ảnh dùng nền trắng + icon nhạt, không dùng khối xám.

---

## 3. Bảng màu sáng

Hai bảng dưới đây đều **không có nền tối nào**. Cả hai được làm từ các bảng A và C trong [competitor-research.md](competitor-research.md) mục 6, có chỉnh lại. Tỷ lệ tương phản tính theo công thức WCAG 1.4.3. Chữ thường cần ≥ 4,5:1, viền ô nhập và điều khiển cần ≥ 3:1 (WCAG 1.4.11).

Hai thay đổi chung cho cả hai bảng:
- **Canvas `#f6f7f9` thay cho xám ấm `#f4f4f2`.** Xám ấm cạnh ảnh sản phẩm nền trắng trông đục. Xám lạnh rất nhạt làm thẻ trắng nổi rõ hơn. Cách này giống GearVN `#f5f5f5`, Thế Giới Di Động `#f2f4f7`, Phong Vũ `#f8f8fc` (nghiên cứu mục 2).
- **Chữ `#273449` thay cho `#1f2b4d`.** Vẫn là navy của thương hiệu nhưng nhẹ hơn một bậc: 12,55:1 trên trắng, vẫn trên mức AAA 7:1. Cảm giác chữ nhẹ hơn chủ yếu đến từ việc giảm độ đậm ở mục 4.

### Bảng 1: Cam sáng (đề xuất)

Giữ nhận diện navy và cam đã chốt, bỏ mọi khối tối.

| Token | Mã | Dùng cho | Tương phản |
|---|---|---|---|
| `--c-bg`, `--c-card` | `#ffffff` | Nền trang chi tiết, thẻ, header, ô nhập | — |
| `--c-canvas` | `#f6f7f9` | Nền trang danh sách, footer, hàng chẵn bảng thông số | — |
| `--c-accent-soft` | `#fff4e6` | Dải Gaming, khối giá, chip và trang đang chọn | chữ chính 11,55:1 |
| `--c-ink` | `#273449` | Chữ chính, giá | 12,55:1 trên trắng; 11,71:1 trên canvas |
| `--c-muted` | `#5b6478` | Chữ phụ, giá gốc gạch ngang | 5,93:1 trên trắng; 5,54:1 trên canvas |
| `--c-border` | `#e3e6eb` | Viền thẻ, đường chia (trang trí) | — |
| `--c-control` | `#7b8496` | **Viền ô nhập, checkbox, nút viền** | 3,76:1 trên trắng; 3,51:1 trên canvas |
| `--c-accent` | `#f7941d` | Nền nút mua, nhãn giảm giá, số trên icon giỏ | chữ `#273449` trên cam 5,50:1 |
| `--c-accent-text` | `#a85400` | Chữ cam: link nhấn, "Computer" trên logo | 5,34:1 trên trắng; 4,92:1 trên `#fff4e6` |
| `--c-sale` | `#b42318` | Giá đang giảm | 6,57:1 |
| `--c-stock` | `#0f7d45` | Còn hàng | 5,20:1 |
| Zalo | nền `#0068ff`, chữ trắng | Nút Zalo ở header (màu chính thức của Zalo); trang sản phẩm dùng nút viền | 4,75:1 |

- **Không bao giờ chữ trắng trên cam** (2,28:1).
- Cam chỉ dùng cho: nút "Thêm vào giỏ" và "Đặt hàng", nhãn `-%`, số trên icon giỏ. Mọi trạng thái "đang chọn" dùng `--c-accent-soft` + viền `--c-accent-text`.

### Bảng 2: Xanh tươi + cam cho nút mua

Lấy xanh làm màu tương tác chính, cam chỉ còn ở nút mua. Trông "công nghệ" và mát hơn, nhưng có hai màu nhấn nên phải giữ vai trò rất chặt.

| Token | Mã | Dùng cho | Tương phản |
|---|---|---|---|
| `--c-bg`, `--c-card` | `#ffffff` | như bảng 1 | — |
| `--c-canvas` | `#f6f7f9` | như bảng 1 | — |
| `--c-primary` | `#1d4ed8` | Nút "Tìm", link, chip và trang đang chọn, focus ring | chữ trắng 6,70:1; trên canvas 6,25:1 |
| `--c-primary-soft` | `#eef3ff` | Dải Gaming, nền chip đang chọn | chữ chính 11,29:1; chữ xanh 6,03:1 |
| `--c-ink`, `--c-muted`, `--c-control` | như bảng 1 | | |
| `--c-accent` | `#f7941d` | **Chỉ** nút "Thêm vào giỏ", "Đặt hàng" | chữ `#273449` 5,50:1 |
| `--c-sale`, `--c-stock`, Zalo | như bảng 1 | | |

### Vì sao không chọn đỏ

Đỏ là màu của GearVN, CellphoneS, HACOM, Phi Long và Đà Com (nghiên cứu mục 3.11). Trong đó Phi Long và Đà Com là hai cửa hàng ở Đà Nẵng. Logo hiện tại cũng đã có chữ "Computer" màu cam. Chọn đỏ thì lẫn vào đối thủ và phải làm lại logo.

### Đề xuất

**Bảng 1.**
- Giữ thương hiệu đã chốt.
- Cam khác hẳn hai phe đỏ và xanh dương của đối thủ.
- Ít thay đổi code nhất.

Chọn bảng 2 nếu muốn cảm giác "mát" và quen kiểu Phong Vũ, Dell, ASUS. Trang so sánh trực quan (trang Gear hiện tại, bảng 1, bảng 2 và so sánh chữ): https://claude.ai/artifact/CqV5M9zuQ4oubYjoqgWcWV

---

## 4. Chữ

**Giữ IBM Plex Sans + Plex Mono** (đã có bộ ký tự tiếng Việt, đã nạp qua `next/font`). Chỉ đổi thang độ đậm:

| Vai trò | Hiện tại | Mới |
|---|---|---|
| h1 trang chủ, tên sản phẩm ở trang chi tiết | 600 | 600 |
| h2 section, tiêu đề nhóm lọc, tên thẻ | 600 | 500 |
| Tên sản phẩm trong thẻ | 600 | 500, cỡ 15px, tối đa 2 dòng |
| Nội dung, mô tả, ô nhập | 400 | 400 |
| Nút, nhãn, tab | 600 | 500 |
| Giá bán | 600 | 600, số tabular |
| Giá gốc gạch ngang, chữ phụ | 400 | 400, màu chữ phụ |

- Bỏ trọng lượng 700 (đang dùng 2 chỗ). Chỉ nạp 400, 500, 600.
- Chữ nội dung 16px, line-height 1.55. Không chữ nào dưới 13px.
- **Phương án thay:** Be Vietnam Pro (thiết kế riêng cho tiếng Việt, nét tròn và thoáng hơn Plex). Đổi font là đổi cả giọng thương hiệu, nên chỉ làm nếu sau bước giảm độ đậm vẫn thấy chữ nặng. Xem cả hai trên trang so sánh.

---

## 5. Thay đổi từng thành phần

Định dạng Before/After theo emil-design-eng. Mọi màu lấy từ token, không viết hex trong module.

### 5.1 Token và nền tối

| Before | After | Why |
|---|---|---|
| `[data-theme='dark']` đổi cả trang sang navy | Xóa khối dark trong `tokens.css`, xóa `ThemeSync`, `ThemeScript` | Yêu cầu của chủ: không phông nền tối |
| Trường `theme: light/dark` của danh mục | Đổi thành `theme: light/accent` (migration đổi giá trị enum) | Danh mục Gaming vẫn có điểm nhận diện, nhưng sáng |
| `--c-surface: #f4f4f2` dùng làm nền thẻ | `--c-canvas` cho nền trang danh sách, thẻ dùng `--c-card: #fff` | Thẻ trắng nổi trên canvas, trang sáng hơn |
| Hex viết cứng (`#fff`, `#f1f1ef`, `#9aa0ad`, `#6b7280`) | Token `--c-card`, `--c-placeholder`, `--c-placeholder-icon`, `--c-muted` | Một chỗ đổi, cả site đổi |

### 5.2 Header

| Before | After | Why |
|---|---|---|
| Ô tìm kiếm nền xám `#f4f4f2` | Nền trắng, viền 1px, focus ring 2px màu nhấn | Ô tìm kiếm là hành động chính, phải sáng và rõ |
| Nút "Chat Zalo với cửa hàng" khối cam to | Header: nút nền xanh Zalo `#0068ff`, chữ trắng, **logo Zalo chính thức**, kèm giờ trả lời. Trang sản phẩm: nút viền có logo Zalo, đứng cạnh nút cam "Thêm vào giỏ" | Cam để dành cho nút mua. Logo thật dễ nhận ra hơn chữ. Trên trang sản phẩm chỉ một nút được tô màu |
| Không có thông tin nhanh | Dải mỏng trên cùng (32px, nền nhạt): giao và lắp đặt tận nơi Đà Nẵng, hotline, giờ mở cửa | Mẫu phổ biến ở các chuỗi trong nước (xem nghiên cứu); đưa sự thật cụ thể nhất lên đầu |
| Hàng danh mục không đánh dấu mục chứa trang hiện tại (chỉ có kiểu khi menu mở) | Gạch chân 2px màu nhấn + `aria-current` ở mục chứa trang hiện tại | Khách biết mình đang ở đâu |

### 5.3 Thẻ sản phẩm (một kiểu cho toàn site)

| Before | After | Why |
|---|---|---|
| `background: var(--c-surface)` xám | Nền trắng, viền `--c-border`, bo 12px | Sáng hơn, ảnh nền trắng liền với thẻ |
| Ô trống `#f1f1ef` + icon | Nền trắng + icon nhạt + tên hãng mờ | Thiếu ảnh vẫn gọn, không thành mảng xám |
| Nút giỏ **khối cam** trên mỗi thẻ | Nút icon viền, chỉ tô màu nhấn khi hover hoặc focus | Lưới 8 thẻ không còn 8 khối cam |
| Tên 600 | Tên 500, 15px, 2 dòng | Nhẹ, đọc lướt nhanh |
| "Liên hệ báo giá" màu cam đậm | Giữ chữ, màu chữ phụ đậm + icon Zalo nhỏ | Không cạnh tranh với giá thật |
| Hover nhấc 2px | Giữ, thêm bóng mức 1, chỉ trong `@media (hover: hover) and (pointer: fine)` | Đúng quy tắc hover của emil |
| Không có nhấn khi bấm | `:active { transform: scale(0.98) }`, 160ms `--ease-out` | Cảm giác bấm được trên cảm ứng |

### 5.4 Trang danh mục và bộ lọc

| Before | After | Why |
|---|---|---|
| Nền trang trắng, cột lọc không có khung | Nền canvas, cột lọc là thẻ trắng | Tách lớp rõ, sáng hơn |
| Chip giá đang chọn: khối navy | Nền màu nhấn nhạt + viền màu nhấn + chữ đậm 500 | Không còn khối tối |
| Phân trang trang hiện tại: khối navy | Giống chip đang chọn | Một kiểu "đang chọn" cho toàn site |
| Chip lọc đang áp dụng (`ActiveChips`) theo kiểu cũ | Cùng kiểu "đang chọn" mới: nền nhạt, viền, nút xóa 44px | Đồng bộ với chip giá và phân trang |

### 5.5 Trang chi tiết sản phẩm

| Before | After | Why |
|---|---|---|
| Khối giá nằm trơn | Khối giá trên nền nhạt, giá 28px 600, giá gốc và % giảm cạnh bên | Giá là thứ khách tìm đầu tiên |
| Khối cam kết 2 dòng | 3–4 dòng có icon: giao và lắp đặt tận nơi, bảo hành bao lâu, đổi trả, thanh toán | Tín hiệu tin cậy ngay cạnh nút mua |
| Thư viện ảnh nền xám | Nền trắng, viền mảnh | Đồng bộ với thẻ |
| Bảng thông số | Giữ hàng xen kẽ, dùng `--c-canvas` cho hàng chẵn | Sáng hơn `#f4f4f2` |

### 5.6 Trang chủ

| Before | After | Why |
|---|---|---|
| Hero: chữ trái, khung ảnh trống phải | Giữ bố cục, ảnh thật quầy/bàn lắp ráp; dưới hero thêm **hàng 4 cam kết** có icon | Sự thật cụ thể ngay màn đầu |
| 6 thẻ danh mục to, 1,5 màn hình | Một hàng 6 ô gọn (ảnh sản phẩm tách nền trên nền nhạt + tên), 3×2 trên mobile | Tiết kiệm một màn hình cho sản phẩm |
| Nút "Tìm" navy | Nút màu nhấn | Bỏ khối tối |
| Section Gaming nền navy | Dải màu nhấn nhạt chạy hết chiều ngang, ảnh gear lớn; "khoảnh khắc" ảnh hiện dần giữ nguyên | Vẫn là khoảnh khắc của trang, nhưng sáng |
| Thẻ PC dựng sẵn nền xám | Thẻ trắng, nhãn ngân sách là chip màu nhấn nhạt | Đồng bộ thẻ |

### 5.7 Khu Gaming (danh mục `accent`)

- Header trang danh mục: dải màu nhấn nhạt cao khoảng 120px, tên danh mục + một dòng mô tả + 3–4 hãng gear nổi bật (logo chính thức).
- Lưới sản phẩm, bộ lọc, header, footer giống mọi danh mục khác.
- Không neon, không gradient tím, không nền đen.

### 5.8 Giỏ hàng, đặt hàng, footer

- Ngăn kéo giỏ và trang đặt hàng: nền trắng, phần tóm tắt đơn trên nền canvas. Bỏ hex viết cứng trong `Cart.module.css` và `Checkout.module.css`.
- Footer: nền canvas, 4 cột (cửa hàng, chính sách, hỗ trợ, kết nối Zalo), đủ tên pháp lý, MST, địa chỉ, giờ mở cửa. Trên bản build ở máy footer chỉ hiện tên và hotline vì cấu hình chưa nhập đủ; cần nhập trong admin trước khi ra mắt.

### 5.9 Chuyển động (emil-design-eng)

| Before | After | Why |
|---|---|---|
| Hover thẻ và ảnh không giới hạn thiết bị ở vài chỗ | Mọi hover nằm trong `@media (hover: hover) and (pointer: fine)` | Chạm trên điện thoại không kích hoạt hover giả |
| Nút không có trạng thái nhấn | `:active { transform: scale(0.97) }` 160ms `--ease-out` | Phản hồi tức thì khi bấm |
| Số trên icon giỏ nảy khi thêm | Giữ, 200ms `--ease-out`, không dùng bounce | Phản hồi đúng việc vừa làm |
| Khoảnh khắc Gaming 700ms | Giữ, chạy một lần, tắt dưới `prefers-reduced-motion` | Đã đúng, chỉ đổi nền |

---

## 6. Học từ đối thủ

Chi tiết và nguồn: [competitor-research.md](competitor-research.md) mục 4 và 5. Bảng dưới đã đối chiếu với code hiện tại. Phần lớn mục "bắt buộc có" trong nghiên cứu **site đã làm ở đợt 1**: gợi ý tìm kiếm có ảnh và giá, hiểu chữ không dấu (`SearchPopover`, `lib/domain/text.ts`); số đếm ở mỗi lựa chọn lọc; khoảng giá theo triệu kèm ô nhập; nút "Chỉ còn hàng"; chip lọc đang chọn (`ActiveChips`); đặt hàng một trang không cần tài khoản; JSON-LD Product; bảo hành trên trang sản phẩm; PC dựng sẵn ở `/build-pc`.

Những gì **còn thiếu**:

| Ưu tiên | Việc | Học từ | Ghi chú |
|---|---|---|---|
| Phải có | **Dải thông tin trên cùng**: giao và lắp đặt tận nơi Đà Nẵng · hotline · giờ mở cửa | Phong Vũ, Overclockers UK, Đà Com | Giờ đã có trong cài đặt (`openingHours`), chỉ cần hiện lên |
| Phải có | **Nút Zalo ghi giờ trả lời**, ví dụ "Zalo tư vấn · 8h–21h" | An Phát, Nguyễn Công, HACOM | Một kênh duy nhất, đến thẳng chủ cửa hàng |
| Phải có | **Khối dịch vụ cạnh nút mua** đủ 4 dòng: giao và lắp đặt, bảo hành N tháng, đổi trả, thanh toán COD/chuyển khoản | GearVN "Dịch vụ VIP", Thế Giới Di Động "cam kết" | Hiện có 2 dòng |
| Phải có | **"Giá đã gồm VAT"** cạnh giá, nếu đúng với chính sách của cửa hàng | HACOM, An Phát | Cần chủ xác nhận |
| Phải có | **Viền ô nhập đạt 3:1** | WCAG 1.4.11 | Ô giá ở bộ lọc và trang tạo đơn nhanh đang 1,27:1 |
| Nên có | **Chip "Chọn theo nhu cầu"** đầu trang Laptop, PC: Văn phòng / Học tập / Gaming / Đồ họa | HACOM, Phong Vũ, Lenovo | Có thể dùng danh mục con sẵn có (`laptop-van-phong`, `laptop-gaming`…) |
| Nên có | **Build PC tự chọn linh kiện** + nút "Gửi cấu hình cho {tên chủ} kiểm tra qua Zalo", không kiểm tra tương thích tự động | GearVN, Newegg | Nghiên cứu thấy GearVN vẫn để lọt bo AM4 khi đã chọn CPU LGA 1700 |
| Nên có | **Thông số lắp vừa** trên trang VGA, nguồn, case: công suất nguồn khuyến nghị, chiều dài VGA (mm) | Newegg, HACOM, Overclockers UK | Thêm trường vào bảng thông số |
| Nên có | **So sánh 2–3 sản phẩm** bằng bảng đơn giản | GearVN, Thế Giới Di Động, Dell | |
| Nên có | **"Báo khi có hàng"** cho sản phẩm hết hàng, gửi qua Zalo | Logitech G | |
| Để sau | Trả góp theo tháng, quiz "Giúp tôi chọn", giá riêng khi build trọn bộ | HACOM, Logitech G, An Phát | Cần đối tác hoặc chính sách |
| Để sau | Đánh giá Google thật trên trang chủ | Overclockers UK | Chỉ khi có đánh giá thật; không bao giờ tự viết |

**Không học** (nghiên cứu mục 5): pop-up khi vào trang, banner dọc hai bên, carousel tự chạy, tuyết rơi theo mùa, video livestream nổi, số đếm khẩn cấp, bắt đăng nhập khi mua, khuyến mãi chồng nhiều lớp, header hoặc footer nền tối, chữ trắng trên màu tươi.

---

## 7. Các bước làm

Mỗi bước là một nhánh, chạy đủ test rồi mới gộp vào `main`, giống đợt 1.

| Bước | Nội dung | File chính | Kiểm tra |
|---|---|---|---|
| 1. Token và bỏ nền tối | Token mới, xóa khối dark, migration `theme: dark → accent`, xóa `ThemeSync`/`ThemeScript`, thay hex viết cứng | `styles/tokens.css`, `collections/Categories.ts`, `migrations/`, `ThemeSync.tsx`, `ThemeScript.tsx`, `[...category]/page.tsx`, `page.tsx` | Sửa `tests/e2e/listing.spec.ts:128-150` và `pages.spec.ts:19-20` thành "không trang nào có `data-theme=dark`"; script tương phản cho mọi cặp chữ/nền |
| 2. Thành phần dùng chung | Thẻ sản phẩm, header, ô tìm kiếm, chip đang chọn, phân trang, nút, Zalo | `ProductCard`, `Header`, `SearchPopover`, `FilterPanel`, `Pagination`, `Inquiry`, `ZaloButton`, `BottomBar` | e2e hiện có; chụp 1440 và 390 trước/sau |
| 3. Trang danh mục và chi tiết | Canvas + thẻ trắng, khối giá, cam kết, chip lọc đang áp dụng | `ListingShell`, `[...category]`, `san-pham/[slug]`, `BuyBox`, `Gallery` | e2e listing, pdp; chụp |
| 4. Trang chủ | Hàng cam kết, danh mục gọn, dải Gaming sáng | `app/(frontend)/page.tsx`, `components/home/*` | e2e pages; chụp |
| 5. Giỏ, đặt hàng, footer | Bỏ hex, nền mới, footer 4 cột | `Cart`, `Checkout`, `Footer` | e2e cart, checkout |
| 6. Tính năng học từ đối thủ | Theo mục 6, mức "phải có" trước | Tùy mục | Test cho từng tính năng |

**Kiểm tra chung trước khi gộp mỗi bước:**
- Mọi cặp chữ/nền đạt ≥ 4,5:1 (chữ chính ≥ 7:1), viền điều khiển ≥ 3:1.
- Chụp lại home, `/gear`, `/linh-kien/vga`, một trang sản phẩm, giỏ, đặt hàng ở 1440 và 390; so với ảnh trước.
- `pnpm test:unit`, `test:int`, `test:e2e` (cả perf) xanh.
- Thử bàn phím: focus ring thấy rõ trên nền trắng và canvas.

## 8. Không làm

- Không nền tối ở bất kỳ đâu, kể cả footer và Gaming.
- Không banner chạy tự động, pop-up, đếm ngược giả, nhãn nhấp nháy.
- Không tím, không gradient, không neon.
- Không chữ xám nhạt cho nội dung (dưới 4,5:1).
- Không đổi luồng đặt hàng, Zalo, VietQR trong đợt này.
