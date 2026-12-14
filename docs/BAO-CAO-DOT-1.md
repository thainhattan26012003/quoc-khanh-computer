# Báo cáo đợt 1: Web bán hàng Quốc Khánh Computer

Ngày 14/12/2026. Nhánh `dot-1`, chưa merge vào `main`. Tài liệu liên quan: [spec.md](spec.md), [design-plan.md](design-plan.md), [kế hoạch đợt 1](superpowers/plans/2026-12-13-dot-1-web-ban-hang.md), [deploy.md](deploy.md), [assets-needed.md](assets-needed.md), [zalo-bot-spike.md](zalo-bot-spike.md).

## 1. Tình trạng

- **Đã làm đủ 14 task** của kế hoạch đợt 1. Mỗi task đã qua review riêng về đúng yêu cầu và chất lượng code. Task nào bị review chỉ lỗi thì đã sửa và review lại cho tới khi đạt.
- **Đã review cuối cho cả nhánh** bằng model mạnh nhất. Review cuối tìm ra 5 lỗi và đã sửa hết: 1 nghiêm trọng (nhập Excel làm tồn kho quay về con số lúc xuất file), 4 quan trọng. Bản sửa đã được review lại và duyệt.
- **Kiểm tra lần cuối** (`pnpm verify:code` gồm unit, tích hợp, migration, e2e trên bản build production, hiệu năng): xem kết quả ở mục 7.
- **Chưa deploy.** Bước tạo Supabase/Vercel/Resend, deploy và ra mắt cần bạn làm, theo checklist ở [deploy.md](deploy.md).

## 2. Đã có những gì

**Khách hàng:**
- Trang chủ 8 phần.
- 6 nhóm danh mục, có bộ lọc lưu trong URL. Nút Back đi lùi qua từng bước lọc.
- Trang sản phẩm, có JSON-LD cho Google.
- Tìm kiếm: gợi ý ngay khi gõ, không cần dấu, chấp nhận gõ sai nhẹ.
- Ngăn kéo giỏ hàng, trên mobile vuốt xuống để đóng.
- Đặt hàng một trang:
  - Kiểm tra lại giá ngay trước khi gửi.
  - Bấm hai lần hay mạng chập chờn vẫn chỉ tạo một đơn.
  - Chặn spam theo IP và theo SĐT.
- Trang đặt thành công: mã đơn, mã VietQR (khi chọn chuyển khoản), nút "Gửi đơn cho cửa hàng qua Zalo" (sao chép nội dung đơn rồi mở Zalo của chủ cửa hàng).
- Tra đơn, Build PC theo ngân sách, yêu cầu báo giá sỉ.
- Góc tư vấn, trang giới thiệu, chính sách, sitemap/robots.
- Khu Gaming nền tối.

**Quản trị:**
- Sản phẩm, danh mục, hãng, đơn hàng.
- Sổ kho ghi lại mọi lần thay đổi tồn. Đổi trạng thái đơn có khóa dòng: bấm "Chốt" hay "Hủy" cùng lúc vẫn trừ/hoàn kho đúng một lần.
- Dashboard 4 khối, kèm cảnh báo khi có đơn chưa báo được qua Zalo.
- Nút chuyển trạng thái đơn một chạm, và "Hủy đơn" có hộp xác nhận.
- Trang **Tạo đơn nhanh** trên điện thoại cho đơn Zalo/tại quầy. Hàng "Liên hệ báo giá" nhập được giá đã chốt.
- Xuất/nhập Excel: tồn kho chỉ cộng/trừ phần chênh lệch kế toán sửa, nên không xóa mất đơn đã bán trong lúc sửa file.
- Nhật ký ai sửa gì.

**Báo đơn:**
- Zalo Bot là kênh chính.
- Email (Resend) là kênh dự phòng.
- Trạng thái báo được lưu trên từng đơn.

**Vận hành:**
- Dữ liệu mẫu 317 sản phẩm, dùng `seed:sample`, xóa bằng `purge:sample`.
- `check:launch` chặn ra mắt khi còn dữ liệu mẫu hoặc thiếu cài đặt.
- Migration và lệnh `check:migrations`.
- Test e2e chạy trên bản build production.
- Đo hiệu năng trên 4G giả lập:

| Trang | LCP | CLS |
|---|---|---|
| Trang chủ | khoảng 2,0 giây | 0 |
| Trang sản phẩm | khoảng 1,2 giây | 0 |

## 3. Chạy thử trên máy

```bash
cd p:/ba/web
docker compose -f docker-compose.test.yml up -d   # Postgres dev (54328) + test (54329)
pnpm dev                                           # http://localhost:3000, admin ở /admin
```

- Lần đầu vào `/admin` sẽ phải tạo tài khoản quản trị.
- DB dev đã có sẵn dữ liệu mẫu. File `.env.local` đang để `SHOW_SAMPLE=1` để hiện dữ liệu mẫu.
- Lệnh kiểm tra:
  - `pnpm verify:code`: unit + tích hợp + migration + e2e + hiệu năng, mất khoảng 15–20 phút.
  - `pnpm verify`: như trên cộng thêm `check:launch`. Trên máy dev lệnh này **luôn báo lỗi**, vì còn dữ liệu mẫu. Đó là đúng thiết kế.

## 4. Việc bạn cần làm (theo thứ tự)

1. **Nâng Node lên ≥ 22.23.5.** Máy đang dùng 22.14, Next/Payload chỉ cảnh báo nhưng nên nâng.
2. **Dựng thử Zalo Bot** theo [zalo-bot-spike.md](zalo-bot-spike.md):
   1. Ba tạo bot và nhắn cho bot một tin.
   2. Chạy script, sau đó chạy lại sau 3 ngày và sau 8 ngày.
   3. Nếu bot không gửi được thì chuyển sang Telegram. Chỉ cần đổi trong `web/src/lib/notify/zaloBot.ts`, giữ nguyên cách gọi hàm.
3. **Cho mình biết khách thường gọi ba là gì** (ví dụ "anh Khánh"). Điền vào `site-settings.ownerDisplayName` để nút ghi "Hỏi anh Khánh qua Zalo". Bỏ trống thì nút ghi "Chat Zalo với cửa hàng".
4. **Chụp ảnh thật** theo danh sách [assets-needed.md](assets-needed.md), và gom ảnh sản phẩm.
   - Lưu ý: dòng 20 của file đó nói "sửa trang chính sách mẫu rồi purge". Dòng này **sai**. Lệnh purge sẽ xóa luôn trang mẫu, nên làm theo [deploy.md](deploy.md) §8.4: tạo trang chính sách thật sau khi purge.
5. **Viết nội dung chính sách thật** (bảo hành, đổi trả, giao hàng, bảo mật) và vài bài Góc tư vấn. Trang mẫu có đánh dấu `[cần điền: …]` ở những chỗ cần thông tin của cửa hàng.
6. **Tạo Supabase, Vercel, Resend và deploy** theo [deploy.md](deploy.md):
   1. Chạy migration bằng kết nối trực tiếp.
   2. Điền `site-settings`.
   3. Tạo một đơn thật để thử Zalo Bot và email.
7. **Ra mắt** theo [deploy.md](deploy.md) §8:
   1. `purge:sample`
   2. Nhập Excel thật ở `/nhanh/excel`. Lần đầu nhớ tick "Tạo mới nếu chưa có".
   3. Tạo trang chính sách và bài viết thật.
   4. Bỏ `SHOW_SAMPLE`.
   5. Chạy `pnpm check:launch`, phải ra exit 0.
   6. Sau đó mới trỏ tên miền.
   7. Thông báo Bộ Công Thương sau khi web chạy thật.
8. **Merge nhánh `dot-1` vào `main`** khi bạn đã xem xong. Mình chưa merge.

## 5. Các quyết định mình đã tự đưa ra trong lúc chạy

Kế hoạch có chỗ để ngỏ hoặc tự mâu thuẫn, nên mình đã tự quyết những điểm dưới đây. Mỗi mục ghi kèm cái giá nếu quyết định sai. Bạn xem lại, chỗ nào không đồng ý thì sửa.

| # | Quyết định | Nếu sai thì |
|---|---|---|
| R1 | Task 1 chỉ viết script và hướng dẫn dựng thử Zalo Bot. Phần thử 3 và 8 ngày chờ ba làm. Code báo đơn viết cho Zalo Bot, chưa có Telegram. | Bot không hợp thì phải đổi phần gửi trong `zaloBot.ts`. |
| R2 | Mình tự khởi tạo git và `.gitignore` trước khi giao task 2. | Không ảnh hưởng gì. |
| R3 | Task 6 được sửa `Products.ts` để thêm hook ghi sổ kho khi sửa tồn tay. | Không ảnh hưởng gì. |
| R4 | API tra đơn trả về thêm: hình thức thanh toán, đơn giá từng dòng, link VietQR. Không trả địa chỉ, tên, SĐT. | Ai có SĐT + mã đơn thì xem được hàng và tổng tiền. |
| R5 | Sản phẩm mẫu chưa có ảnh, web hiện khung giữ chỗ. | Web trông trống cho tới khi có ảnh. |
| R6 | e2e chạy trên DB test riêng trong Docker. Về sau đã chuyển sang chạy trên bản build production (R24). | Không ảnh hưởng gì. |
| R7 | Task 14 không đụng tài khoản bên ngoài. Deploy và ra mắt để bạn làm. | Ra mắt phải chờ bạn. |
| R8 | DB dev cũng chạy Postgres trong Docker (cổng 54328). | Không ảnh hưởng gì. |
| R9 | Định dạng URL bộ lọc: `brand=a,b` · `price=min-max` · `stock=1` · `key=v1,v2` · sort/page lược bỏ khi là mặc định. Trường `brand` của sản phẩm dùng slug của hãng. | Phải sửa lại trang danh mục. |
| R10 | S3 và Resend chỉ bật khi có biến môi trường tương ứng. Thiếu `PAYLOAD_SECRET` hoặc `DATABASE_URL` thì báo lỗi rõ ràng. | Không ảnh hưởng gì. |
| R11 | Form "Nhờ build / báo giá" gửi về `/api/inquiries/submit`, vì `/api/inquiries` trùng với REST mặc định của Payload. Đơn hàng, yêu cầu, sổ kho đều đóng với public. | Không ảnh hưởng gì. |
| R12 | Tạo đơn với trạng thái "Đã chốt" thì trừ kho ngay. Sản phẩm tạo mới kèm tồn thì ghi sổ "Tồn ban đầu". Giới hạn tần suất lưu trong collection ẩn `request-logs`. Zalo chờ tối đa 8 giây. | Muốn khác thì phải sửa lại hook. |
| R13 | Đường dẫn Excel: `/api/products/export` và `/api/products/import`. Script chạy bằng `payload run`. | Không ảnh hưởng gì. |
| R14 | Danh mục và hãng là cấu trúc thật, lệnh purge không xóa. | Không ảnh hưởng gì. |
| R15 | Giao diện viết bằng CSS Modules + token, icon Phosphor, thông báo bằng sonner. Cache dùng `cacheComponents` của Next 16. | Đổi sang hướng khác phải làm lại phần giao diện. |
| R16 | URL danh mục là `/<cha>/<con>`. Danh mục cha liệt kê cả sản phẩm của danh mục con, chỉ lọc theo hãng/giá/tồn. | Không ảnh hưởng gì. |
| R17 | Mỗi lần đổi bộ lọc là một bước trong lịch sử trình duyệt, nên Back đi lùi từng bước. | Lịch sử trình duyệt có nhiều bước hơn. |
| R18 | Chỉ mục tìm kiếm nằm ở `/search-index.json`. | Không ảnh hưởng gì. |
| R19 | "Thường mua kèm" để sang đợt 2, vì chưa có lịch sử đơn để tính. | Trang sản phẩm chỉ có "Sản phẩm liên quan". |
| R20 | Bước kiểm tra giá trước khi gửi đơn đọc thẳng DB, không qua cache. Sửa giá là cache hết hạn ngay (`expire: 0`). | Lần xem đầu tiên sau khi sửa giá chậm hơn một chút. |
| R21 | Dữ liệu mẫu có 3 bài tư vấn và 4 trang chính sách mẫu, đánh dấu `[cần điền]`. Lệnh purge xóa chúng, `check:launch` chặn ra mắt khi còn. | Phải viết trang chính sách thật trước khi ra mắt. |
| R22 | Trang chủ chỉ nêu 3 cam kết có trong spec: giao và lắp đặt tận nơi trong nội thành Đà Nẵng, tư vấn qua Zalo, COD hoặc chuyển khoản. Đã bỏ các câu kiểu "Bảo hành tại cửa hàng", "Sửa chữa". | Muốn thêm cam kết khác thì bổ sung sau. |
| R23 | SĐT chỉ bắt buộc với đơn đặt trên web. Đơn tạo nhanh (Zalo/tại quầy) để trống được. Biểu đồ doanh thu để sang đợt 2. | Đơn không có SĐT thì không tra đơn được. |
| R24 | Thêm migration và lệnh `check:migrations`. e2e chạy trên bản build production với tối đa 2 worker. Test hiệu năng chạy riêng. | Chạy e2e lâu hơn vài phút. |
| R25 | Đợt sửa sau review cuối: nhập Excel chỉ áp phần chênh lệch tồn; giữ "Liên hệ báo giá" khi xuất/nhập Excel; script ra mắt không tự sửa cấu trúc DB; chặn xóa đơn đã chốt; tạo đơn nhanh nhập được giá cho hàng "Liên hệ"; thống nhất nhãn trạng thái đơn. | Không ảnh hưởng gì. |

## 6. Hạn chế đã biết (chấp nhận được để ra mắt, nên làm ở đợt sau)

- **Lượng tồn kho có thể lệch chút ít.** Khi 2 đơn khác nhau cùng chứa một sản phẩm được chốt đúng cùng lúc, hoặc đang nhập Excel đúng lúc có đơn chốt, số `stockQty` có thể lệch. Sổ kho vẫn ghi đúng, chỉ con số tồn là lệch. Cách sửa: khóa dòng sản phẩm.
- **API công khai lộ dữ liệu bán hàng.** `/api/products` đang trả về `stockQty` và `soldCount` chính xác, đối thủ có thể dò được số bán. Cách sửa: giới hạn quyền đọc từng trường.
- **Đường dẫn không tồn tại vẫn trả mã 200.** Trên bản production, danh mục hoặc sản phẩm không tồn tại trả mã 200 kèm `noindex` (đây là hành vi của `cacheComponents`), chưa trả 404. Trang lọc cũng chưa có thẻ `canonical`. Nên sửa cho SEO sau khi ra mắt.
- **Có thể bị chặn nhầm khi dùng 4G.** Khách dùng mạng di động có thể dùng chung IP với nhiều người khác, nên giới hạn 10 lần tra đơn / 10 lần đặt hàng mỗi 10 phút có thể chặn nhầm. Theo dõi lỗi 429 sau khi ra mắt.
- **Một số tiện ích nhỏ:**
  - Chạm lại nút mega menu trên tablet không đóng menu.
  - Bảng `request-logs` chưa có lệnh dọn dẹp.
  - Checkout phải chờ gửi Zalo xong (tối đa 8 giây) mới trả kết quả cho khách.
- **`pnpm lint` đang hỏng** do cấu hình ESLint của template (lỗi circular JSON), có từ trước khi làm, chưa sửa.

Danh sách đầy đủ các lỗi nhỏ đã hoãn (kèm phân loại "phải sửa hay để lại" của review cuối) nằm ở [superpowers/ledger-dot-1.md](superpowers/ledger-dot-1.md).

## 7. Kết quả kiểm tra lần cuối

Chạy ngày 14/12/2026 trên commit `db50cce`, lệnh `pnpm verify:code`. Kết quả: **exit 0, tất cả đều đạt.**

| Hạng mục | Kết quả |
|---|---|
| Unit test | 123/123 (12 file) |
| Test tích hợp (Payload + Postgres test) | 64/64 (8 file) |
| `check:migrations` | OK: migration chạy sạch trên DB rỗng, không còn migration chờ |
| E2E trên bản build production (`next build` + `next start`) | 81/81. Bản build production chạy thành công trong bước này. |
| Hiệu năng (4G giả lập, CPU chậm 4 lần) | Trang chủ LCP 2036 ms, CLS 0. Trang sản phẩm LCP 1044 ms, CLS 0.0001. |
| TypeScript (`tsc --noEmit`) | Không lỗi |

Chưa kiểm tra được:
- `pnpm lint` (cấu hình đang hỏng).
- Gửi tin thật qua Zalo Bot và Resend (chưa có tài khoản).
- Chạy trên Supabase/Vercel thật.
