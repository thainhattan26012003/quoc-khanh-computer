# Triển khai và cổng kiểm tra trước ra mắt

Tài liệu cho người phụ trách kỹ thuật (lập trình viên) triển khai website Quốc Khánh Computer. Ứng dụng nằm trong thư mục `web` (Next.js 16 + Payload 3 + Postgres). Tài liệu chỉ ghi **tên** biến môi trường, không ghi giá trị. Không dán khóa/mật khẩu vào chat, email hay commit lên git.

Trạng thái: mã nguồn, migration và các lệnh kiểm tra đã sẵn sàng. Các bước tạo tài khoản bên ngoài (Supabase, Vercel, Resend), đơn thử thật và ra mắt (mục 2 đến 9 bên dưới) là việc của chủ dự án, làm theo thứ tự.

## 0. Cần sẵn sàng trước

- Node.js theo `engines` trong `web/package.json`: `^22.23.5 || ^24.22.3 || >=26.13.1`. Máy dev hiện đang dùng Node 22.14 nên pnpm báo cảnh báo "Unsupported engine"; nên nâng lên 22.23.5 trở lên. Vercel phải chọn đúng dòng Node 22.x (hoặc 24.x) trong Project Settings.
- pnpm 9, 10 hoặc 11. Docker (chỉ để chạy Postgres dev/test trên máy).
- File Excel sản phẩm thật (xem mục 8). Chưa có thì chưa ra mắt.

## 1. Kiểm tra mã trước khi triển khai

Trong `web`:

| Lệnh | Việc làm |
|---|---|
| `pnpm test:unit` | Test đơn vị (vitest). |
| `pnpm test:int` | Test tích hợp với DB test (cổng 54329). |
| `pnpm test:e2e` | `test:func` rồi `test:perf`. Chạy trên **bản build production** (`next build` rồi `next start -p 3100`, distDir `.next-e2e`, DB test, `SHOW_SAMPLE=1`). `test:func`: các spec chức năng, tối đa 2 worker. `test:perf`: `perf.spec.ts` chạy riêng sau cùng, 1 worker (LCP < 2500 ms, CLS < 0.1 trên 4G giả lập, CPU chậm 4 lần); số đo chỉ có ý nghĩa khi chạy riêng như vậy. |
| `pnpm check:migrations` | Tạo DB tạm `qk_migrate_check` trong container test, chạy `payload migrate` + `migrate:status`, rồi xóa DB tạm. e2e và test:int dùng **push** nên không đi qua migration; chỉ lệnh này kiểm chứng migration. |
| `pnpm test:e2e:dev` | Như trên nhưng chạy `next dev` (chậm, dễ flaky hơn, chỉ để gỡ lỗi). |
| `pnpm verify:code` | `test:unit` + `test:int` + `check:migrations` + `test:e2e`. |
| `pnpm verify` | `verify:code` rồi `check:launch`. |

Lưu ý quan trọng về `check:launch` trong `pnpm verify`: nó chạy trên DB mà `DATABASE_URL` đang trỏ tới. Trên máy dev/test luôn có dữ liệu mẫu và `SHOW_SAMPLE=1`, nên `pnpm verify` **thất bại ở bước cuối theo thiết kế**. Chỉ coi `pnpm verify` là đạt khi chạy với `DATABASE_URL` của production (sau khi đã dọn dữ liệu mẫu, mục 8). Ở máy dev dùng `pnpm verify:code`.

Các spec cũng chạy được với bản preview đã deploy (không dựng server local) bằng lệnh sau, không phải `pnpm test:e2e`:
`E2E_PROD_URL=<địa chỉ preview> pnpm exec playwright test --config=playwright.prod.config.ts` (thêm `tests/e2e/perf.spec.ts` sau tên config để chỉ đo hiệu năng). Bản preview phải bật `SHOW_SAMPLE=1` và dùng DB riêng đã seed (`pnpm seed:sample`); không chạy e2e (có ghi đè giá qua API) trên DB production thật.

## 2. Biến môi trường

Danh sách theo `web/.env.example`. Đặt trong Vercel (Project Settings, Environment Variables); local dùng `web/.env.local` (không commit).

| Tên | Dùng để làm gì | Bắt buộc |
|---|---|---|
| `DATABASE_URL` | Chuỗi kết nối Postgres. Production: dùng **connection pooler** của Supabase (mục 3). | Có |
| `DATABASE_URL_TEST` | DB test local (cổng 54329) cho `test:int`, `test:e2e`. Không đặt trên Vercel. Phải chứa chữ `test` trong tên DB. | Chỉ dev |
| `DATABASE_POOL_MAX` | Số kết nối tối đa mỗi tiến trình. Mặc định 10; script `build` ép 5. Khuyến nghị trên Vercel: **3 đến 5** (mỗi hàm serverless mở pool riêng, pooler Supabase giới hạn số kết nối). | Nên đặt |
| `PAYLOAD_SECRET` | Chuỗi bí mật ngẫu nhiên dài (ký token đăng nhập). Tạo mới cho production, không dùng lại giá trị dev. | Có |
| `NEXT_PUBLIC_SITE_URL` | Địa chỉ gốc của site (https, không có dấu `/` cuối), dùng cho sitemap, robots, liên kết tuyệt đối, email. Đặt cho từng môi trường (preview và production khác nhau). | Có |
| `SHOW_SAMPLE` | `1` = hiện sản phẩm/bài viết/trang mẫu. **Phải bỏ hẳn (hoặc để trống) khi ra mắt**; `check:launch` chặn nếu còn. | Preview: `1`; Production: bỏ |
| `S3_ENDPOINT` | Địa chỉ S3 của Supabase Storage (mục 3). | Có trên production |
| `S3_BUCKET` | Tên bucket (`media`). Khi biến này có, Payload lưu ảnh lên S3; không có thì lưu đĩa local (không dùng được trên Vercel). | Có trên production |
| `S3_REGION` | Region của dự án Supabase. | Có trên production |
| `S3_ACCESS_KEY_ID` | Khóa truy cập S3. | Có trên production |
| `S3_SECRET_ACCESS_KEY` | Khóa bí mật S3. | Có trên production |
| `RESEND_API_KEY` | Khóa Resend để gửi email (báo đơn dự phòng). Không có thì email chỉ in ra console. | Có trên production |
| `EMAIL_FROM` | Địa chỉ người gửi, thuộc domain đã xác minh ở Resend (ví dụ `don-hang@<domain>`). Thiếu thì dùng `onboarding@resend.dev` (chỉ để thử). | Có trên production |
| `EMAIL_FROM_NAME` | Tên hiển thị người gửi (mặc định "Cửa hàng"). | Tùy chọn |
| `ZALO_BOT_TOKEN` | Token Zalo Bot để báo đơn cho chủ cửa hàng. | Có (xem mục 6) |
| `ZALO_BOT_CHAT_ID` | `chat_id` của chủ cửa hàng nhận tin. | Có (xem mục 6) |
| `ZERNIO_API_KEY` | Khóa API Zernio, để đọc và gửi tin Messenger, bình luận (mục 5b). | Có (cho Hộp thư) |
| `ZERNIO_ACCOUNT_ID` | Mã tài khoản fanpage trong Zernio. **Phải đặt**: nhờ nó, tài khoản khác trong cùng team Zernio không lọt vào Hộp thư. Thiếu thì webhook từ chối mọi request (503). | Có (cho Hộp thư) |
| `ZERNIO_WEBHOOK_SECRET` | Khóa ký webhook Zernio (chép sau khi tạo webhook, mục 5b). Thiếu thì webhook từ chối mọi request. | Có (cho Hộp thư) |
| `ZERNIO_API_BASE` | Đổi địa chỉ API Zernio. **Chỉ dùng khi test**, để trống trên Vercel. | Chỉ test |
| `ZERNIO_HUMAN_AGENT` | `1` = nhân viên được trả lời tin Messenger đã quá 24 giờ (đến 7 ngày) bằng tag HUMAN_AGENT. Chỉ đặt `1` sau khi phép thử "human agent" đạt (mục 5b). | Tùy chọn |
| `ANTHROPIC_API_KEY` | Khóa API Anthropic cho bot (tốn tiền theo lượt trả lời). | Có (cho bot) |
| `BOT_MODEL` | Model của bot. Để trống = `claude-opus-5-5`. Chủ chọn sau khi chạy `bot-eval` (mục 5b). | Tùy chọn |
| `BOT_MODEL_WEB` | Model riêng cho chat trên web. Để trống = như `BOT_MODEL`. Khuyến nghị `claude-haiku-5-5` nếu `bot-eval` cho thấy Haiku trả lời đạt (mục 5b, trần chi phí chat web). | Tùy chọn |
| `WEB_CHAT_DAILY_CAP` | Số câu bot trả lời tối đa trên web mỗi ngày Việt Nam. Số nguyên dương; để trống hoặc sai = `300`. Khuyến nghị 50 đến 100 nếu web dùng Opus 5.5 (mục 5b). | Tùy chọn |
| `CRON_SECRET` | Chuỗi bí mật ngẫu nhiên. Vercel gửi nó kèm lệnh cron 05:00 sáng (`web/vercel.json`); thiếu thì cron bị từ chối. | Có (cho bot) |

Chỉ cần đặt biến cho đúng môi trường (Production / Preview). Không đặt `DATABASE_URL_TEST` lên Vercel.

## 3. Supabase (Postgres + Storage)

1. Tạo project Supabase, chọn region gần Việt Nam (Singapore).
2. **Database**: hai chuỗi kết nối. `DATABASE_URL` trên Vercel (chạy thật) dùng **connection pooler** (Supavisor, chế độ transaction, cổng 6543). Riêng lệnh `payload migrate` (mục 4) mặc định dùng **kết nối trực tiếp** (cổng 5432, hoặc pooler chế độ session): pooler chế độ transaction thường làm hỏng prepared statement và advisory lock mà migration dùng.
3. `DATABASE_POOL_MAX`: 3 đến 5.
4. **Storage**: tạo bucket tên `media`, đặt **public read** (ảnh sản phẩm hiển thị công khai; ghi chỉ qua khóa S3 phía server).
5. Tạo **S3 access keys** (Project Settings, Storage, S3 Connection): lấy endpoint, region, access key ID, secret để đặt vào `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`; `S3_BUCKET=media`. Code dùng `forcePathStyle: true`, đúng với Supabase.
6. Dùng **hai** project (hoặc hai DB) tách biệt cho preview (có dữ liệu mẫu) và production, để dữ liệu mẫu không lẫn vào DB thật.

## 4. Migration cơ sở dữ liệu

Schema production đi qua **migration**, không dùng chế độ push.

- Migration khởi tạo nằm ở `web/src/migrations/` (`20261213_200905_initial.ts` và `index.ts`), cấu hình `migrationDir` trong `web/src/payload.config.ts`. Đã kiểm chứng: chạy trên DB rỗng tạo ra 26 bảng, 225 cột, 123 index, giống hệt schema do push tạo ở DB test.
- **Production chạy `pnpm payload migrate` trước (hoặc ngay khi) deploy**, với `DATABASE_URL` là chuỗi kết nối **trực tiếp** của DB production:

  ```
  cd web
  # DATABASE_URL = chuỗi KẾT NỐI TRỰC TIẾP (cổng 5432) hoặc pooler chế độ session, không phải pooler transaction 6543
  # Windows PowerShell: $env:DATABASE_URL="<url trực tiếp>"; pnpm payload migrate
  DATABASE_URL="<url trực tiếp>" pnpm payload migrate
  ```

  Chạy lại nhiều lần an toàn (chỉ chạy migration chưa áp dụng; lịch sử ở bảng `payload_migrations`).
- Khi sửa schema (thêm/đổi trường, collection): chạy `pnpm payload migrate:create <tên>`, commit file sinh ra (cả `index.ts`), rồi `migrate` trên production ở lần deploy kế tiếp. Không sửa file migration đã deploy.
- e2e và test:int dùng push nên không chứng minh được migration; `pnpm check:migrations` (có trong `verify:code`) chạy migration trên DB rỗng để kiểm chứng.
- **Không bao giờ dùng push trên production.** Push chỉ tự bật khi `NODE_ENV` khác `production` (dev/test); trên Vercel `NODE_ENV=production` nên tự tắt. Không chạy `pnpm dev` với `DATABASE_URL` production từ máy local. Các script chạy bằng `payload run` mà chạm DB thật (`purge:sample`, `check:launch`, `seed:sample:prod`) đã đặt sẵn `PAYLOAD_MIGRATING=true` để tắt push; nếu không, adapter Postgres sẽ push schema và ghi dòng `dev | -1` vào `payload_migrations`. `pnpm check:migrations` kiểm tra điều này (chạy `check:launch` trên DB đã migrate rồi đòi không có dòng `dev`). Riêng `pnpm seed:sample` (không hậu tố) dành cho DB dev, được phép push.
- Bước build trên Vercel cần **kết nối được DB** (trang tĩnh đọc dữ liệu lúc build): chạy `migrate` xong rồi mới build, và `DATABASE_URL` có sẵn trong môi trường build.

### Đợt "17 hiệu ứng" (nhánh `hieu-ung`): migrate trước khi build

Bản này thêm cột `products.sale_ends_at` (ngày hết giá giảm). `pnpm build` dựng sẵn các trang có đọc cột này, nên build hoặc chạy bản mới trên DB **chưa migrate** sẽ hỏng (build lỗi, trang trả 500). Thứ tự bắt buộc khi triển khai bản này:

1. **Sao lưu DB production** (Supabase: Database, Backups; hoặc `pg_dump`) và thử mở bản sao lưu.
2. `pnpm payload migrate:status` với `DATABASE_URL` = chuỗi kết nối trực tiếp của DB production: xem migration nào còn chờ.
3. `pnpm payload migrate` (cùng `DATABASE_URL` đó). Lệnh áp `20261218_102139_sale_ends_at`, và cả `20261218_060000_category_theme_accent` nếu DB còn thiếu. Chạy `migrate:status` lại: không còn dòng nào chờ.
4. Rồi mới `pnpm build` và deploy (trên Vercel: deploy sau khi bước 3 xong).

Ghi chú:
- Cột mới cho phép rỗng: **quay lại bản code cũ mà giữ nguyên DB là an toàn** (code cũ không đọc cột này).
- `down` của migration này **xóa cột** cùng mọi ngày hết giá đã nhập. Chỉ chạy `pnpm payload migrate:down` khi thật sự muốn bỏ dữ liệu đó; muốn quay lại thì chỉ cần deploy lại code cũ.
- DB dev (chế độ push): `pnpm dev` tự thêm cột, không cần chạy migrate.

### Chuyển sang kho có giá vốn (phiếu kho, tồn chỉ đổi qua phiếu)

Bản này thêm sổ kho có giá vốn bình quân, phiếu kho (nhập mua, xuất hủy, trả nhà cung cấp, khách trả hàng, tồn đầu kỳ, kiểm kê) và hai migration: `20261219_163329_kho_gia_von` (sổ kho, phiếu, nhà cung cấp, thuế suất, khóa sổ, điền dữ liệu cũ) và `20261219_205015_stock_movements_chain_idx` (chỉ mục đọc sổ kho theo sản phẩm và thời điểm). Từ bản này **số tồn chỉ đổi qua phiếu**: cột Tồn trong Excel sản phẩm và ô Tồn kho trên trang sản phẩm chỉ để xem.

Điều kiện và thứ tự:

1. **Chạy `pnpm payload migrate` trước `pnpm dev` kế tiếp** trên mọi DB đã có dòng trong sổ kho (`stock_movements`), gồm cả DB dev. Chế độ push của `pnpm dev` không thêm được cột `occurred_at` (NOT NULL) vào bảng đã có dữ liệu; chỉ migration điền giá trị cho các dòng cũ.
2. Migration cần **Postgres 12 trở lên** (Supabase đạt yêu cầu).
3. **Tập dượt migration trên bản sao DB production trước ngày triển khai.** `pnpm check:migrations` chỉ chứng minh migration chạy trên DB rỗng; phần điền dữ liệu cũ (dòng sổ kho, dòng "Đối chiếu khi chuyển đổi", thuế suất dòng đơn) không có test tự động. Khôi phục bản sao lưu production vào một DB tạm, chạy `pnpm payload migrate` với `DATABASE_URL` của DB tạm (ghi lại thời gian chạy), rồi kiểm bằng SQL; hai câu dưới đây phải trả **0 dòng**:
   ```sql
   -- Sổ kho của từng sản phẩm cộng lại bằng tồn.
   SELECT p.id, p.sku, p.stock_qty, SUM(m.qty_change) AS so_kho
   FROM products p LEFT JOIN stock_movements m ON m.product_id = p.id
   GROUP BY p.id HAVING p.stock_qty <> COALESCE(SUM(m.qty_change), 0);
   -- Dòng "Đối chiếu khi chuyển đổi" đứng đầu chuỗi của sản phẩm.
   SELECT d.id, d.product_id FROM stock_movements d
   WHERE d.note = 'Đối chiếu khi chuyển đổi'
     AND EXISTS (SELECT 1 FROM stock_movements m WHERE m.product_id = d.product_id AND (m.occurred_at, m.id) < (d.occurred_at, d.id));
   ```
   `pnpm payload migrate:status` trên DB tạm không còn dòng chờ. Xong thì xóa DB tạm.
4. Sao lưu DB production trước khi migrate, rồi `pnpm payload migrate:status` và `pnpm payload migrate` với `DATABASE_URL` là chuỗi kết nối trực tiếp (như mục 4).
5. **Từ lúc migrate đến lúc bản mới chạy: không chốt, không hủy đơn, không nhập Excel sản phẩm.** Code cũ không ghi được dòng sổ kho vào bảng đã migrate (cột `occurred_at` bắt buộc, không có giá trị mặc định): chốt hoặc hủy đơn báo lỗi 500 và không lưu gì (an toàn, nhưng nhân viên sẽ tưởng web hỏng). Khách vẫn đặt đơn mới được (đơn mới chưa trừ kho). Báo trước cho nhân viên; chạy migrate ngay trước khi deploy và deploy ngay sau đó để cửa sổ này chỉ vài phút (thời gian migrate đo ở bước 3).

Thử phiếu tồn đầu kỳ cỡ thật trên staging (cổng ra mắt, làm trước ngày ra mắt):

Phiếu tồn đầu kỳ đầu tiên có khoảng 1.100 dòng và chưa được thử ở cỡ đó. Ghi sổ chạy trong **một transaction**, khóa mọi sản phẩm trên phiếu (khách chốt đơn trong lúc đó phải chờ), và tính lại giá vốn từng sản phẩm (khoảng 6–7 truy vấn mỗi dòng). Trên DB staging, với bản build production (không phải `pnpm dev`):

1. Tạo khoảng 1.100 sản phẩm (nhập file Excel sản phẩm thật vào staging).
2. Tải mẫu Tồn đầu kỳ ở `/admin/excel`, điền giá nhập cho mọi dòng, tải lên (`POST /api/inventory-vouchers/import`). Ghi thời gian.
3. Mở phiếu nháp `/admin/kho/phieu/<id>` (trình soạn phiếu): đo thời gian hiện trang lần đầu; sửa một dòng, bấm **Lưu nháp**, đo thời gian. Phiếu trên 200 dòng hiện 100 dòng một trang, có ô tìm trong phiếu; lưu vẫn gửi đủ mọi dòng.
4. Bấm **Ghi sổ** (`POST /api/inventory-vouchers/<id>/post`): đo thời gian, so với giới hạn thời gian chạy hàm của gói Vercel đang dùng.
5. Đặt **Function Region** của Vercel cùng vùng với Supabase (Singapore, `sin1`; Project Settings, Functions). Hàm ở vùng khác thì mỗi truy vấn thêm một lượt đi về xa, 7.000 truy vấn sẽ rất chậm.

Ghi kết quả đo vào đây. Nếu trang admin không dùng được hoặc ghi sổ gần giới hạn thời gian: chia file tồn đầu kỳ thành nhiều file, **mỗi file tối đa 200 dòng**, tải lên và ghi sổ lần lượt từng phiếu.

Ngày chứng từ của phiếu tồn đầu kỳ (DK):

- Phiếu DK là phiếu "đặt bằng": số trên phiếu là tồn đúng **tại thời điểm của phiếu**, mọi dòng sổ sau thời điểm đó được tính tiếp lên trên.
- **Để ngày chứng từ là ngày ghi sổ** (mặc định hôm nay) khi số lượng là tồn hiện tại (mẫu điền sẵn tồn hiện tại).
- Chỉ ghi lùi ngày (ví dụ mùng 1) khi số lượng điền vào là tồn **lúc đầu ngày đó**. Điền tồn hôm nay mà ghi ngày mùng 1 thì hàng bán từ mùng 1 đến nay bị trừ hai lần.
- Đơn chốt trước khi có phiếu DK tính giá vốn 0 (lãi gộp và dashboard báo "dòng bán chưa có giá vốn"); phiếu DK ghi sau không tính lại các đơn đó. Vì vậy ghi sổ phiếu DK ngay sau khi nhập sản phẩm, trước đơn đầu tiên.

Nhập tồn đầu kỳ (làm một lần, xem thêm bước 4 của mục 8):

1. Nhập sản phẩm vào hệ thống (Excel sản phẩm, mục 8). Sản phẩm tạo bằng Excel luôn có tồn 0.
2. Mở `/admin/excel` (menu **Báo cáo › Nhập / xuất Excel**), khối **Tồn đầu kỳ**, bấm tải mẫu.
3. Điền **Giá nhập (chưa VAT)** cho mọi dòng có số lượng (mẫu điền sẵn Số lượng bằng tồn hiện tại; mã tồn 0 để trống). Số lượng lấy từ file Excel của kế toán. Dòng không cần thì để trống ô Số lượng. Dòng có số lượng mà thiếu giá nhập là lỗi và cả file bị từ chối.
4. Tải file lên. Hệ thống tạo **phiếu Tồn đầu kỳ (DK) ở trạng thái nháp**, không ghi sổ. Có lỗi (SKU lạ, thiếu giá, số âm) thì không tạo gì và báo từng dòng (bảng Dòng / Lỗi, có nút chép danh sách lỗi).
5. Bấm **Mở phiếu nháp** (hoặc menu **Kho › Phiếu kho**, tab Nháp), kiểm lại số lượng, giá nhập và ngày chứng từ (xem trên). Nút **In** in bản nháp để soát.
6. Bấm **Ghi sổ**: hộp thoại tóm tắt tác động (tồn và giá trị tồn tăng bao nhiêu, phiếu lùi ngày) rồi mới ghi.
7. Mở báo cáo nhập–xuất–tồn: không còn cảnh báo "chưa có giá vốn đầu kỳ". Mã nào còn trong cảnh báo là mã chưa có trên phiếu DK có giá.

Kiểm kê hằng kỳ làm tương tự với khối **Kiểm kê** (mẫu có cột Tồn hệ thống và Số đếm; ô Số lượng là **số đếm được**, không phải số chênh); phiếu kiểm kê nháp cũng phải kiểm rồi Ghi sổ.

Khóa sổ tháng (kế toán làm sau khi đã nộp số liệu một tháng):

1. Admin, menu **Hệ thống › Cài đặt cửa hàng** (Site settings), ô **"Khóa sổ đến hết ngày"**: chọn ngày cuối tháng đã nộp, Lưu. Chỉ khóa được đến hôm qua.
2. Từ đó không ghi sổ, không hủy phiếu có ngày chứng từ đến hết ngày khóa, không sửa dòng hàng của đơn có dòng sổ kho trong những ngày đó, và giá vốn những ngày đó không bị tính lại: báo cáo tháng đã khóa không đổi.
3. Cần sửa số của tháng đã khóa: lùi ngày khóa, sửa bằng phiếu (hủy rồi chép thành phiếu mới), tải lại báo cáo, rồi khóa lại. Mọi lần lưu Site settings có trong nhật ký.

Bảng thuế suất GTGT mặc định (Site settings): migration điền sẵn 8 % từ 01/07/2025 (NĐ 174/2025) và **10 % từ 01/01/2027**. Dòng 2027 là suy ra (giảm thuế hết hạn 31/12/2026), chưa có văn bản: nếu có văn bản gia hạn, sửa dòng này **trước 01/01/2027**. Thuế suất của dòng đơn chụp lúc tạo dòng và không tính lại, nên sửa muộn thì các đơn đã tạo giữ thuế suất cũ.

### Đợt "giao diện quản trị" (nhánh `quan-tri`): không có migration

Bản này chỉ đổi giao diện quản trị (Payload admin): menu trái tiếng Việt, nền sáng, các màn hình nghiệp vụ mới và vài endpoint đọc `/api/staff/*` (đều đòi đăng nhập). **Không đổi schema, không có migration**: deploy như bình thường, không cần `migrate` cho bản này (`pnpm check:migrations` vẫn chạy trong `verify:code`).

Đường dẫn mới (menu trái của quản trị dẫn tới tất cả):

| Màn hình | Đường dẫn |
|---|---|
| Tổng quan | `/admin` |
| Phiếu kho (danh sách, soạn, xem) | `/admin/kho/phieu`, `/admin/kho/phieu/moi?type=…`, `/admin/kho/phieu/<id>` |
| Tồn kho | `/admin/kho/ton-kho` |
| Sổ kho | `/admin/kho/so-kho` |
| Báo cáo kho và lãi gộp | `/admin/bao-cao` |
| Nhập / xuất Excel | `/admin/excel` |
| Tạo đơn nhanh | `/admin/tao-don` |

- Đường dẫn cũ `/nhanh/bao-cao`, `/nhanh/excel`, `/nhanh/tao-don` chuyển hướng (307, giữ nguyên query) sang đường dẫn mới; dấu trang cũ vẫn dùng được.
- Trang in giữ đường dẫn `/nhanh/in/phieu/<id>` và `/nhanh/in/don/<mã đơn>`, nay không còn khung trang khách.
- Form Payload cũ của phiếu kho và sổ kho (`/admin/collections/inventory-vouchers/…`, `/admin/collections/stock-movements`) đã ẩn: mở là "Không tìm thấy". REST và Local API của hai collection không đổi.
- **Máy dev sau khi pull:** xóa các thư mục `.next*/dev` cũ (`web/.next/dev`, `web/.next-e2e/dev`…) trước khi chạy `pnpm dev` hoặc `pnpm exec tsc`. Kiểu sinh sẵn trong đó còn trỏ tới các file `(frontend)/nhanh/*` đã xóa nên kiểm kiểu và build báo lỗi giả.

## 5. Vercel

1. Import repo; **Root Directory = `web`**. Framework: Next.js. Build command mặc định theo `package.json` (`pnpm build`), package manager pnpm.
2. Node.js version: 22.x hoặc 24.x thỏa `engines` (`^22.23.5 || ^24.22.3`). Nếu Vercel chọn bản thấp hơn, build sẽ báo lỗi engine.
3. Khai báo toàn bộ biến ở mục 2. Preview: `SHOW_SAMPLE=1`, DB preview. Production: không có `SHOW_SAMPLE`, DB production.
4. Thứ tự lần đầu: tạo DB, chạy `pnpm payload migrate` (mục 4), rồi deploy. Với preview cần dữ liệu mẫu: sau migrate chạy `pnpm seed:sample:prod` (không push schema) với `DATABASE_URL` của DB preview. Trên máy dev dùng `pnpm seed:sample`.
5. Đặt `NEXT_PUBLIC_SITE_URL` đúng địa chỉ của môi trường đó; đổi sang tên miền thật khi ra mắt (mục 9) rồi deploy lại.

## 5b. Hộp thư và bot

Hộp thư gom tin Messenger, bình luận fanpage và chat web về `/admin`; bot tự trả lời (nghỉ 0 giờ đến 5 giờ sáng, giờ Việt Nam). Làm theo thứ tự.

**Trước khi bật thật (chủ làm):**

1. Chạy phép thử Zernio với fanpage thật theo `docs/zernio-spike.md`, rồi sửa mã theo mục "Sau khi chạy xong" của tài liệu đó.
2. Chạy `bot-eval` với khoảng 30 câu hỏi thật của khách và chọn model (xem bên dưới). Chủ là người chấm và quyết định.

**Thứ tự lên production:**

1. `pnpm payload migrate` **trước khi build** (mục 4). Bản này có migration `20261222_055124_hop_thu` (bảng hội thoại, tin nhắn, cột cài đặt bot), `20261222_123506_inbox_private_reply` (đánh dấu tin nhắn riêng) và `20261222_124016_web_chat_switch` (ô "Hiện khung chat trên web", mặc định tắt).
2. Đặt biến môi trường ở mục 2 trên Vercel. Bắt buộc có `ZERNIO_ACCOUNT_ID` (giữ các tài khoản khác của team Zernio ra ngoài) và `CRON_SECRET` (Vercel gửi nó cho cron 05:00 trong `web/vercel.json`).
3. Tạo webhook Zernio trỏ tới `https://<tên miền>/api/webhooks/zernio` bằng `node web/scripts/zernio-spike.mjs --webhook <địa chỉ>` (chạy từ thư mục gốc repo). Trước đó `web/.env.local` phải có `ZERNIO_API_KEY` và `ZERNIO_ACCOUNT_ID`. Script không in khóa ký ra màn hình mà ghi vào `web/.env.local` (thay giá trị `ZERNIO_WEBHOOK_SECRET` cũ nếu có): mở file đó, chép giá trị `ZERNIO_WEBHOOK_SECRET` sang Vercel, rồi deploy lại. Nếu trước đây đã thử với `--webhook` và địa chỉ tạm (dạng `trycloudflare.com`), vào trang Zernio **xóa webhook thử đó** để nó không còn gửi tin tới địa chỉ đã chết; không xóa webhook trỏ tới tên miền thật.
4. Trong Meta Business Suite: bật **tin nhắn vắng mặt hẹn giờ 0:00 đến 5:00** với đúng câu: "Cửa hàng đã nhận tin nhắn. Từ 0 giờ đến 5 giờ sáng cửa hàng nghỉ, sáng mai cửa hàng trả lời anh/chị ạ." (hằng `AWAY_MESSAGE` trong `web/src/lib/inbox/copy.ts`). Tắt **trả lời tức thì** (instant reply). Đặt cài đặt phản hồi của bot ở Page Settings > Advanced Messaging.
5. `ZERNIO_HUMAN_AGENT=1` chỉ đặt sau khi dòng "human agent" của phép thử Zernio đạt (Meta phải cho phép tag này).
6. **Bước cuối cùng:** bật ô **"Hiện khung chat trên web"** (`webChatEnabled`) trong Cài đặt cửa hàng. Chỉ bật sau khi trang chính sách bảo mật đã ghi việc chat được lưu và xử lý bằng AI (xem "Cần biết"), và chủ đã quyết định model cùng mức trần cho web (`BOT_MODEL_WEB`, `WEB_CHAT_DAILY_CAP`). Ô này mặc định tắt: khi tắt, web không hiện nút chat và `/api/chat` chỉ trả câu "đang tạm tắt", không gọi Claude. Messenger và bình luận không phụ thuộc ô này.

**Chọn model bằng `bot-eval`** (tốn tiền Claude API, chỉ chạy khi chủ đồng ý). Từ `web`: soạn file `data/bot-cau-hoi.json` (ngoài git, đã bỏ tên và số điện thoại khách) dạng `[{ "kenh": "messenger", "cau": "..." }]` (`kenh`: `messenger`, `comment` hoặc `web`), rồi:

```
pnpm exec tsx scripts/bot-eval.ts data/bot-cau-hoi.json --model claude-sonnet-5-5 --yes
```

Chạy lại với `claude-haiku-5-5` và `claude-opus-5-5` để so sánh. Kết quả ghi ở `data/bot-eval-<model>-<ngày>.md` (quyết định, chữ trả lời, thời gian từng câu). Chủ chấm: đúng giá, đúng tình trạng hàng, chuyển cho người đúng lúc, dưới 30 giây. Model chọn xong thì ghi vào `BOT_MODEL`. Không có `--yes` thì script chỉ nói sẽ gọi bao nhiêu câu, bằng model nào, rồi dừng.

**Cần biết:**

- **Trần chi phí chat web (chủ quyết định trước khi bật khung chat):** bot trả lời trên web tối đa `WEB_CHAT_DAILY_CAP` câu mỗi ngày Việt Nam (mặc định **300**), bằng model `BOT_MODEL_WEB` (để trống thì như `BOT_MODEL`). Đổi hai biến này trên Vercel rồi deploy lại là đổi, không cần sửa mã. Một câu trả lời có thể tốn tới **4 lần gọi model**, mỗi lần gửi kèm tới **20 lượt** hội thoại, nên một câu tốn từ khoảng 780đ (một lần gọi, hội thoại ngắn) tới khoảng 4.400đ (4 lần gọi, đủ 20 lượt) với Claude Opus 5.5. Đây là ước tính theo cách tính ở mục chi phí của `docs/research-hop-thu-bot.md` (giá niêm yết, 26.000đ/USD), chưa đo thật. Nếu bị lạm dụng đủ 300 câu mỗi ngày, mức Claude phải trả mỗi ngày:

  | Model web | 300 câu mỗi ngày |
  |---|---|
  | Claude Opus 5.5 | khoảng 234.000đ đến 1.300.000đ |
  | Claude Sonnet 5.5 | khoảng 117.000đ đến 650.000đ |
  | Claude Haiku 5.5 | khoảng 6.000đ đến 33.000đ |

  **Khuyến nghị:** web dùng `BOT_MODEL_WEB=claude-haiku-5-5` nếu `bot-eval` (kênh `web`) cho thấy Haiku trả lời đạt, và/hoặc hạ `WEB_CHAT_DAILY_CAP` xuống 50 đến 100 (với Opus 5.5 thì tối đa khoảng 220.000đ đến 440.000đ mỗi ngày). Câu thứ quá trần trong ngày nhận câu "đang quá tải" kèm nút Zalo.
- **Thời gian chạy hàm trên Vercel:** `/api/cron/inbox-morning` trả lời tối đa 8 hội thoại nối tiếp nhau, mỗi hội thoại tới khoảng 45 giây (4 lần gọi model và hai lần gửi Zernio), nên lần chạy dài nhất khoảng **6 phút** (8 × 45 giây). `/api/chat` và `/api/webhooks/zernio` (bot chạy trong `after()`) mất tới khoảng 45 giây. Tất cả các đường này do `web/src/app/(payload)/api/[...slug]/route.ts` phục vụ. File đó do Payload sinh ra, **không sửa nó**: đặt thời gian tối đa bằng khóa `functions` trong `web/vercel.json` (Root Directory là `web`), ví dụ `"functions": { "src/app/(payload)/api/[...slug]/route.ts": { "maxDuration": 300 } }`, với số giây lớn nhất gói Vercel đang dùng cho phép. Nếu gói cho dưới 6 phút thì lần cron dài nhất có thể bị cắt giữa chừng: hội thoại chưa tới lượt không được bot trả lời sáng đó, vẫn nằm trong Hộp thư cho bố.
- **Chính sách bảo mật** (`bao-mat`): bổ sung rằng tin nhắn, bình luận và chat web của khách được lưu trong hệ thống của cửa hàng, đi qua Zernio và Anthropic (xử lý bằng AI) để soạn câu trả lời. Phải xong trước khi bật khung chat trên web (bước 6 ở trên); khung chat cũng ghi dòng này ngay dưới tên khung.
- **Tắt khẩn cấp:** ô **"Bot tự trả lời"** (`botEnabled`) trong Cài đặt cửa hàng tắt bot cho mọi kênh ngay, không cần deploy. Hộp thư vẫn nhận tin để nhân viên trả lời tay. Ô **"Hiện khung chat trên web"** tắt riêng khung chat trên web (ẩn nút chat).

## 6. Resend và Zalo Bot

**Resend** (email dự phòng khi báo đơn):
1. Tạo tài khoản, thêm domain gửi mail, thêm bản ghi DNS (SPF, DKIM) do Resend cung cấp, chờ xác minh.
2. Tạo API key, đặt `RESEND_API_KEY`. Đặt `EMAIL_FROM` thuộc domain đã xác minh (và `EMAIL_FROM_NAME` nếu muốn).
3. Email báo đơn gửi tới `notifyEmail` trong site-settings (mục 7).

**Zalo Bot** (kênh báo đơn chính cho chủ cửa hàng): làm theo `docs/zalo-bot-spike.md` (tạo bot, lấy `chat_id`, kiểm tra gửi tin). Đặt `ZALO_BOT_TOKEN` và `ZALO_BOT_CHAT_ID` trên Vercel. Định dạng API trong code cần đối chiếu lại với tài liệu chính thức của Zalo trước khi tin cậy.

## 7. Tài khoản admin đầu tiên và cài đặt cửa hàng

1. Sau khi deploy, mở `<NEXT_PUBLIC_SITE_URL>/admin`. DB trống thì Payload hiện màn hình "Create first user": tạo tài khoản quản trị đầu tiên với email thật và mật khẩu mạnh, lưu trong trình quản lý mật khẩu. Làm ngay sau deploy vì ai vào trước sẽ tạo được admin.
2. Mở menu **Hệ thống › Cài đặt cửa hàng** (Site settings) và điền:

| Trường | Ghi chú |
|---|---|
| `legalName` | Tên pháp nhân đầy đủ (hiện ở chân trang). |
| `brandName` | Tên thương hiệu. |
| `taxCode` | Mã số thuế. `check:launch` bắt buộc. |
| `address` | Địa chỉ cửa hàng. Bắt buộc. |
| `hotline` | Số điện thoại hiển thị. |
| `openingHours` | Giờ mở cửa. |
| `zaloPhone` | Số Zalo của cửa hàng. Bắt buộc. |
| `zaloGreeting` | Lời chào mặc định khi khách mở Zalo. |
| `ownerDisplayName` | Tên chủ cửa hàng hiển thị cho khách. |
| `bank` (`bankId`, `accountNo`, `accountName`) | Tài khoản nhận chuyển khoản (mã ngân hàng theo VietQR). `bank.bankId`, `bank.accountNo`, `bank.accountName` bắt buộc. |
| `notifyEmail` | Email nhận báo đơn (qua Resend). |
| `installmentEnabled` | Bật/tắt mục trả góp. |
| `boCongThuongUrl` | Điền **sau** khi Bộ Công Thương xác nhận thông báo (mục 9). Chưa có thì để trống, không điền địa chỉ giả. |

`check:launch` chặn ra mắt nếu thiếu `taxCode`, `zaloPhone`, `address`, `notifyEmail`, `bank.bankId`, `bank.accountNo`, `bank.accountName`.

## 8. Cổng ra mắt (làm đúng thứ tự)

Chỉ làm khi đã có **file Excel sản phẩm thật**. Chưa đạt toàn bộ thì **không trỏ tên miền** vào site.

1. Làm trên môi trường production (DB production đã `migrate`, mục 4). Xác nhận `DATABASE_URL` trỏ đúng DB cần dọn.
2. `pnpm purge:sample`: xóa sản phẩm, bài viết, trang mẫu (script không push schema vào DB đã migrate). **Chạy trước khi lập bất kỳ phiếu kho nào**: phiếu kho là chứng từ kế toán, nên purge từ chối (và không xóa gì) khi có phiếu, kể cả phiếu nháp, nhắc tới sản phẩm mẫu; nó cũng từ chối khi đơn hàng dùng sản phẩm mẫu.
3. Nhập Excel thật: đăng nhập, mở `/admin/excel`, khối **Sản phẩm**, **tick "Tạo mới nếu chưa có"** (lần nhập đầu DB chưa có sản phẩm nào) rồi thả hoặc chọn file `.xlsx`. Trang **xem trước** trước khi ghi: "Sẽ cập nhật n mã, tạo mới m mã, k dòng lỗi" kèm bảng dòng lỗi; chưa ghi gì cho tới khi bấm **Áp dụng** (bấm **Bỏ** để thôi). Dòng lỗi bị bỏ qua, dòng đúng vẫn được nhập; sửa file rồi nhập lại an toàn. Lưu ý khi chuẩn bị file:
   - Cột bắt buộc có tiêu đề đúng: `SKU` (khóa, dòng đầu). Sản phẩm mới cần thêm `Tên`. Các cột khác: `Danh mục`, `Hãng` (phải trùng tên đã có), `Giá bán` (số hoặc chữ `Liên hệ`), `Giá gốc`, `Tồn`, `Bảo hành (tháng)`, `Thông số ngắn`.
   - **Phải có cột `Trạng thái` với giá trị `Đang bán` (hoặc `Đã đăng`)**; thiếu cột này thì sản phẩm mới mặc định là **Nháp** và không hiện trên website.
   - **Cột `Tồn` chỉ để xem.** Khi nhập, cột này bị bỏ qua: dòng có `Tồn` khác tồn hiện tại thêm cảnh báo "Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê.", và sản phẩm **tạo mới** luôn có tồn 0 dù file ghi số nào. Đổi tồn bằng phiếu kho (nhập mua, xuất hủy, kiểm kê...) hoặc nhập tồn đầu kỳ từ file Excel qua khối "Tồn đầu kỳ" (mục "Chuyển sang kho có giá vốn" ở mục 4). File xuất từ bản cũ còn cột `Tồn lúc xuất` vẫn nhập được (cột này bị bỏ qua).
   - `Giá bán` ghi `Liên hệ` bật chế độ "Liên hệ báo giá" và giữ nguyên giá đã lưu; ghi số thì đặt giá và tắt chế độ này.
4. **Nhập tồn đầu kỳ và ghi sổ phiếu DK** (mục 4, "Nhập tồn đầu kỳ"). Sau bước 3 mọi sản phẩm có tồn 0 và website hiện tất cả là hết hàng cho đến khi phiếu DK được ghi sổ: làm bước này ngay sau bước 3. Kiểm báo cáo nhập–xuất–tồn không còn cảnh báo "chưa có giá vốn đầu kỳ" và tồn trên vài sản phẩm khớp file của kế toán.
5. Thay **trang chính sách** và **bài viết** mẫu bằng nội dung thật. `purge:sample` xóa luôn các trang mẫu, nên phải tạo lại trong `/admin`, mục Pages, với đúng slug để liên kết ở chân trang không bị 404: `bao-hanh`, `doi-tra`, `giao-hang`, `bao-mat` (hiển thị tại `/chinh-sach/<slug>`). Bài viết tư vấn tạo ở mục Posts (hiển thị tại `/tu-van/<slug>`). Nội dung thật do chủ cửa hàng/luật sư duyệt; không để nội dung mẫu.
6. Điền site-settings đủ (mục 7).
7. Bỏ biến `SHOW_SAMPLE` khỏi môi trường production (xóa hẳn), deploy lại.
8. `pnpm check:launch` với `DATABASE_URL` production: phải **exit code 0** ("Sẵn sàng ra mắt"). Script cũng kiểm tra site-settings (kể cả `bank.bankId`, `bank.accountName`, `notifyEmail`) và biến môi trường `ZALO_BOT_TOKEN`, `ZALO_BOT_CHAT_ID`, `NEXT_PUBLIC_SITE_URL` (địa chỉ http/https tuyệt đối) có trong môi trường chạy lệnh (chỉ kiểm tra có hay không, không in giá trị): đặt chúng trong shell trước khi chạy. Nếu in danh sách vấn đề thì sửa từng mục rồi chạy lại. (`pnpm verify` với `DATABASE_URL` production gom luôn test và bước này.)
9. Đặt một đơn thử thật trên bản preview trước đó: chủ cửa hàng phải nhận tin Zalo Bot và email dự phòng phải đến (cả hai kênh).
10. Chỉ khi các bước trên đều đạt mới trỏ tên miền vào Vercel, đổi `NEXT_PUBLIC_SITE_URL` sang tên miền thật và deploy lại.

## 9. Sau ra mắt

- **Thông báo website bán hàng với Bộ Công Thương** (online.gov.vn) theo quy định về thương mại điện tử. Khi có xác nhận, điền `boCongThuongUrl` trong site-settings để chân trang hiện biểu tượng/liên kết đã thông báo.
- Theo dõi đơn đầu tiên, kiểm tra Zalo/email nhận đúng, kiểm tra sitemap và robots tại tên miền thật.
- Sao lưu DB định kỳ (Supabase có sao lưu theo gói); thử khôi phục một lần.
