# Thiết kế: 17 hiệu ứng làm sản phẩm nổi bật (đã chốt 18/12/2026)

Mock: [docs/mock/hieu-ung.html](../../mock/hieu-ung.html). Chủ đã chốt cả 17 hiệu ứng ("chốt hết"), với một sửa: **giữ spec dòng 28**, khách không thấy số tồn.

## Vì sao làm

Sau đợt thiết kế sáng (`docs/redesign-plan.md`), chủ thấy web "hơi đơn điệu". Nguyên nhân: mọi section là "tiêu đề + 4 thẻ trắng cùng cỡ", ảnh sản phẩm phẳng trên nền trắng, hầu như không có phản hồi khi rê hay bấm. Mục tiêu: sản phẩm nổi bật hơn và trang có nhịp, mà vẫn sáng, đọc nhanh, không gây nhiễu.

## Mục tiêu, không làm, không được xảy ra

- **Mục tiêu:** đưa 17 hiệu ứng của mock vào web thật, dùng dữ liệu thật, chạy được trên điện thoại và máy tính.
- **Không làm đợt này:** trang so sánh nâng cao (lọc, đánh dấu khác nhau), tự tắt giá giảm khi qua ngày hết hạn, ảnh 360 độ.
- **Không được xảy ra:**
  - nền tối ở bất kỳ đâu;
  - lộ số tồn (`stockQty`) hay số đã bán (`soldCount`) ra trình duyệt;
  - banner chạy, đếm ngược, pop-up;
  - LCP trang chủ vượt 2,5 giây (test perf);
  - hiệu ứng chạy khi máy bật giảm chuyển động;
  - hover kích hoạt trên màn cảm ứng.

## Ràng buộc

- Bảng màu 1 "Cam sáng" và IBM Plex giữ nguyên. Màu mới đi qua token trong `styles/tokens.css`. `tests/unit/tokens.spec.ts` kiểm tương phản và cấm hex trong CSS module.
- Hover chỉ trong `@media (hover: hover) and (pointer: fine)`. Mọi chuyển động tắt dưới `prefers-reduced-motion: reduce`.
- Nới quy tắc "không gradient" của redesign-plan §8, chỉ cho vệt sáng trắng và bóng sàn mờ. Không tím, không neon.
- Không thêm thư viện. CSS module + vài client component nhỏ.
- Route mới phải thêm vào `NON_CATALOG_ROOTS` (`lib/domain/knownPaths.ts`), nếu không proxy trả 404.
- e2e chạy ở `E2E_PORT=3200`. Cổng 3100 đang bị một server e2e cũ chiếm, không phải phiên này bật.

## Cách làm (đã chọn)

Ba cách đã cân nhắc:
1. **Sửa trực tiếp các thành phần đang có** (ProductCard, FeaturedTabs, GamingMoment, Gallery, BuyBox, trang chủ), thêm dữ liệu cần thiết ở tầng `lib/data`. **Chọn cách này:** ít file mới, test cũ vẫn bám được, mỗi hiệu ứng nằm đúng chỗ nó hiện ra.
2. Bộ thành phần mới song song rồi chuyển dần: hai bản cùng sống, phải dọn sau. Loại.
3. Thư viện animation (GSAP, Framer Motion): nặng thêm bundle, không cần cho hiệu ứng CSS ngắn. Loại.

## Từng hiệu ứng trên web thật

| # | Hiệu ứng | Dữ liệu | Nơi làm |
|---|---|---|---|
| 1 | Bento đầu trang: ô deal lớn, ô Build PC, ô Gear. Hiện lần lượt khi tải, có vệt sáng theo chuột | Deal số 1 (mục 4), giá thấp nhất trong các cấu hình dựng sẵn, danh mục accent đầu tiên kèm ảnh bìa. Thiếu dữ liệu thì bỏ ô; dưới 2 ô thì về khung ảnh như hiện tại | `page.tsx`, component mới `HeroBento` |
| 2 | Sân khấu ảnh: nền màu nhạt, bóng sàn, ảnh `mix-blend-mode: multiply`, rê chuột thì nhấc lên | Ảnh đang có | CSS ProductCard, HeroBento, Build PC, Gaming |
| 3 | Danh mục mỗi mục một màu, có số sản phẩm, ảnh nhô và mũi tên khi rê | 6 token màu theo thứ tự danh mục cấp 1; số sản phẩm đếm cả cây con | `page.tsx`, `getCategoryCounts` |
| 4 | "Giá tốt tuần này": 1 deal lớn, 4 deal nhỏ, số tiền tiết kiệm, ngày hết giá. Không số tồn | Sản phẩm có `compareAtPrice > price`, không hết hàng, xếp theo số tiền tiết kiệm giảm dần, lấy 5. Trường mới `saleEndsAt` (ngày, tùy chọn): chỉ hiện "Giá giảm đến hết dd/mm" khi ngày chưa qua (giờ Việt Nam) | `getDeals`, trường + migration, `DealGrid` |
| 5 | Thẻ nhấc 2px, ảnh phóng nhẹ, tên gạch chân, vệt sáng lướt nhãn giảm giá, bấm thì nhún | — | ProductCard |
| 6 | Rê ngang ảnh để xem ảnh khác, vạch chỉ ảnh đang xem | `ListingProduct.images` (tối đa 3 ảnh). Thẻ 1 ảnh chỉ phóng nhẹ | ProductCard, `toListingProduct` |
| 7 | Chân ảnh hiện bảo hành và 2 thông số phụ khi rê | `warrantyMonths`; `peek` = 2 dòng `specTable` đầu tiên có giá trị chưa nằm trong `shortSpecs`, mỗi chip ≤ 24 ký tự | ProductCard, hàm thuần `peekChips` |
| 8 | Thêm giỏ: ảnh bay vào icon giỏ ≤ 0,42 giây, số nảy, nút thành dấu tick 1,4 giây. Toast "Xem giỏ" giữ như cũ | — | ProductCard, helper `flyToCart`, đích `[data-cart-target]` (header; thanh đáy trên điện thoại) |
| 9 | So sánh tối đa 3: ô "So sánh" trên ảnh, khay trượt lên ở đáy, trang `/so-sanh?ids=` | localStorage `qk-compare`. Trang dựng bảng từ `specTable` của 1–3 sản phẩm, `noindex` | `CompareTray`, `app/(frontend)/so-sanh`, knownPaths |
| 10 | Tab "Bán chạy / Mới về": gạch cam trượt, lưới mờ chéo | — | FeaturedTabs (giữ `aria-pressed` cho test cũ) |
| 11 | Build PC theo ngân sách (khoảnh khắc chính): chọn mức tiền, ảnh case đổi, linh kiện đổi lần lượt, tổng chạy số; nút Zalo gửi cấu hình, link sang sản phẩm | `getPrebuiltByTier` + `specTable` (tối đa 7 dòng). Không có cấu hình nào thì ẩn section | `BuildPicker`; bỏ lưới PrebuiltCard ở trang chủ (`/build-pc` giữ) |
| 12 | Dải Gaming: chữ + ảnh gear lớn một hàng, 4 thẻ hàng dưới, trồi lên lần lượt một lần | Như hiện tại | GamingMoment + CSS |
| 13 | Mua theo hãng: 8 hãng nhiều sản phẩm nhất, chữ lớn, số sản phẩm | `getBrandCounts`. Link `/tim-kiem?q=<tên hãng>` | `page.tsx` |
| 14 | Bạn vừa xem: 4 sản phẩm gần nhất, chỉ hiện khi có | localStorage `qk-recent` (ghi ở trang sản phẩm, tối đa 8). Đọc dữ liệu qua `/cart-items.json` | `RecentlyViewed`, `RecordView` |
| 15 | Kính lúp trên ảnh lớn ở trang sản phẩm; rê ảnh nhỏ 120ms mới đổi; bấm vẫn mở lightbox | Ảnh gốc 1000px | Gallery |
| 16 | Thanh mua dính đáy trên máy tính, hiện khi cuộn qua nút mua (điện thoại vẫn luôn có thanh đáy như hiện tại) | — | BuyBox |
| 17 | Header có bóng khi cuộn; gạch cam vẽ từ trái khi rê mục menu | — | Header (client nhỏ `ScrollShadow`), MegaNav CSS |

**Thứ tự trang chủ:** bento → danh mục → giá tốt tuần này → sản phẩm nổi bật → Build PC → Gaming → mua theo hãng → bạn vừa xem → người bán và dịch vụ → cửa hàng → góc tư vấn.

## Phần để người làm tự quyết

Tên class, chia component nhỏ, thời lượng chuyển động trong khoảng 160–600ms theo mock, kiểu chữ chip (giữ Plex Mono). Ngoài ra, hai việc nếu cần sửa để test xanh thì giữ đúng ý test cũ: test e2e đang bám vào lưới PrebuiltCard trang chủ, và dòng thông tin dưới hero.

## Các lựa chọn tôi tự quyết (chủ kiểm khi đọc)

- Deal chọn tự động theo số tiền tiết kiệm, không thêm cờ "deal tuần này" trong admin. Chủ điều khiển bằng giá gốc và giá bán.
- Bỏ hàng "3 cam kết" dưới hero của mock, vì dải trên cùng và section "Người bán và dịch vụ" đã có (R22: chỉ 3 cam kết trên trang chủ).
- Link hãng đi tới trang tìm kiếm, vì chưa có trang hãng.

## Kết quả kiểm tra (18/12/2026)

Nhánh `hieu-ung` tại e704c2d.

- `pnpm exec tsc --noEmit`: sạch. `pnpm check:migrations`: OK (6 migration, chạy sạch trên DB rỗng).
- Lint: `src` + `tests` 0 lỗi, 6 cảnh báo (có sẵn). `pnpm lint` cả thư mục báo 1187 lỗi, toàn bộ nằm trong `.next-redesign/` (thư mục build cũ, không theo dõi bởi git), không phải mã nguồn.
- Unit: 19 file, 228 test, đạt hết. Int: 10 file, 88 test, đạt hết.
- E2E (cổng 3200, build production): 113 test, 112 đạt, 1 lỗi ở `effects.spec.ts:6` (so sánh: id rác / thứ tự cột). Lỗi chập chờn: chạy lại một mình 1 lần đạt, 2 lần lỗi (trạng thái trống bị lặp 2 bản trong DOM, hoặc các cột/liên kết lặp gấp đôi: nội dung Suspense bản ẩn chưa được hoán đổi khi test đọc). Chưa sửa, cần chủ xem. Vì `test:e2e` dừng khi bộ chức năng lỗi nên perf không chạy trong lượt này, đã chạy riêng bên dưới.
- Perf (`pnpm test:perf`, 3 lượt, đều đạt, CLS 0 mọi lượt): trang chủ LCP 2320 / 1948 / 1492 ms; trang sản phẩm 1928 / 1396 / 1412 ms.
- Ảnh chụp (DB dev, 1440 và 390; trang chủ, /gear, sản phẩm 11 ảnh, /so-sanh; thêm trang chủ giảm chuyển động): không có khối tối, không chồng lấn. Ghi nhận: (1) trang chủ giảm chuyển động chỉ còn phần tử ẩn là nút "So sánh" và dòng peek trên thẻ (chỉ hiện khi rê, đúng thiết kế); (2) ô deal đầu và ảnh Build PC là khung icon vì sản phẩm dev chưa có ảnh; (3) /so-sanh ở 390px chỉ thấy 1 cột, cột thứ hai phải cuộn ngang vì cột nhãn trống chiếm chỗ; (4) trang sản phẩm 390px chụp toàn trang cho thấy thanh mua dính đè lên khối giá (do chụp full-page, cần xem lại bằng tay trên máy thật).
