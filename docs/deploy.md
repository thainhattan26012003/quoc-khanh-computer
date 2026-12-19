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

Bản này thêm sổ kho có giá vốn bình quân, phiếu kho (nhập mua, xuất hủy, trả nhà cung cấp, khách trả hàng, tồn đầu kỳ, kiểm kê) và migration `20261219_163329_kho_gia_von`. Từ bản này **số tồn chỉ đổi qua phiếu**: cột Tồn trong Excel sản phẩm và ô Tồn kho trên trang sản phẩm chỉ để xem.

Điều kiện và thứ tự:

1. **Chạy `pnpm payload migrate` trước `pnpm dev` kế tiếp** trên mọi DB đã có dòng trong sổ kho (`stock_movements`), gồm cả DB dev. Chế độ push của `pnpm dev` không thêm được cột `occurred_at` (NOT NULL) vào bảng đã có dữ liệu; chỉ migration điền giá trị cho các dòng cũ.
2. Migration cần **Postgres 12 trở lên** (Supabase đạt yêu cầu).
3. Sao lưu DB production trước khi migrate, rồi `pnpm payload migrate:status` và `pnpm payload migrate` với `DATABASE_URL` là chuỗi kết nối trực tiếp (như mục 4).

Nhập tồn đầu kỳ (làm một lần):

1. Nhập sản phẩm vào hệ thống (Excel sản phẩm, mục 8). Sản phẩm tạo bằng Excel luôn có tồn 0.
2. Mở `/nhanh/excel`, khối **Tồn đầu kỳ**, bấm tải mẫu.
3. Điền **Giá nhập (chưa VAT)** cho mọi dòng có số lượng (mẫu điền sẵn Số lượng bằng tồn hiện tại; mã tồn 0 để trống). Số lượng lấy từ file Excel của kế toán. Dòng không cần thì để trống ô Số lượng. Dòng có số lượng mà thiếu giá nhập là lỗi và cả file bị từ chối.
4. Tải file lên. Hệ thống tạo **phiếu Tồn đầu kỳ (DK) ở trạng thái nháp**, không ghi sổ. Có lỗi (SKU lạ, thiếu giá, số âm) thì không tạo gì và báo từng dòng.
5. Mở phiếu DK nháp trong admin, kiểm lại số lượng và giá nhập.
6. Bấm **Ghi sổ**.
7. Mở báo cáo nhập–xuất–tồn: không còn cảnh báo "chưa có giá vốn".

Kiểm kê hằng kỳ làm tương tự với khối **Kiểm kê** (mẫu có cột Tồn hệ thống và Số đếm); phiếu kiểm kê nháp cũng phải kiểm rồi Ghi sổ.

## 5. Vercel

1. Import repo; **Root Directory = `web`**. Framework: Next.js. Build command mặc định theo `package.json` (`pnpm build`), package manager pnpm.
2. Node.js version: 22.x hoặc 24.x thỏa `engines` (`^22.23.5 || ^24.22.3`). Nếu Vercel chọn bản thấp hơn, build sẽ báo lỗi engine.
3. Khai báo toàn bộ biến ở mục 2. Preview: `SHOW_SAMPLE=1`, DB preview. Production: không có `SHOW_SAMPLE`, DB production.
4. Thứ tự lần đầu: tạo DB, chạy `pnpm payload migrate` (mục 4), rồi deploy. Với preview cần dữ liệu mẫu: sau migrate chạy `pnpm seed:sample:prod` (không push schema) với `DATABASE_URL` của DB preview. Trên máy dev dùng `pnpm seed:sample`.
5. Đặt `NEXT_PUBLIC_SITE_URL` đúng địa chỉ của môi trường đó; đổi sang tên miền thật khi ra mắt (mục 9) rồi deploy lại.

## 6. Resend và Zalo Bot

**Resend** (email dự phòng khi báo đơn):
1. Tạo tài khoản, thêm domain gửi mail, thêm bản ghi DNS (SPF, DKIM) do Resend cung cấp, chờ xác minh.
2. Tạo API key, đặt `RESEND_API_KEY`. Đặt `EMAIL_FROM` thuộc domain đã xác minh (và `EMAIL_FROM_NAME` nếu muốn).
3. Email báo đơn gửi tới `notifyEmail` trong site-settings (mục 7).

**Zalo Bot** (kênh báo đơn chính cho chủ cửa hàng): làm theo `docs/zalo-bot-spike.md` (tạo bot, lấy `chat_id`, kiểm tra gửi tin). Đặt `ZALO_BOT_TOKEN` và `ZALO_BOT_CHAT_ID` trên Vercel. Định dạng API trong code cần đối chiếu lại với tài liệu chính thức của Zalo trước khi tin cậy.

## 7. Tài khoản admin đầu tiên và cài đặt cửa hàng

1. Sau khi deploy, mở `<NEXT_PUBLIC_SITE_URL>/admin`. DB trống thì Payload hiện màn hình "Create first user": tạo tài khoản quản trị đầu tiên với email thật và mật khẩu mạnh, lưu trong trình quản lý mật khẩu. Làm ngay sau deploy vì ai vào trước sẽ tạo được admin.
2. Mở Globals, **Site settings** (cài đặt cửa hàng) và điền:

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
2. `pnpm purge:sample`: xóa sản phẩm, bài viết, trang mẫu (script không push schema vào DB đã migrate).
3. Nhập Excel thật: đăng nhập, mở `/nhanh/excel`, chọn file `.xlsx`, **tick "Tạo mới nếu chưa có"** (lần nhập đầu DB chưa có sản phẩm nào) rồi bấm "Tải lên và nhập". Không có bước xem trước hay xác nhận: file được nhập ngay và trang hiện kết quả (đã cập nhật, tạo mới, danh sách dòng lỗi và cảnh báo theo số dòng; dòng lỗi bị bỏ qua, dòng đúng vẫn được nhập, sửa file rồi nhập lại an toàn). Lưu ý khi chuẩn bị file:
   - Cột bắt buộc có tiêu đề đúng: `SKU` (khóa, dòng đầu). Sản phẩm mới cần thêm `Tên`. Các cột khác: `Danh mục`, `Hãng` (phải trùng tên đã có), `Giá bán` (số hoặc chữ `Liên hệ`), `Giá gốc`, `Tồn`, `Bảo hành (tháng)`, `Thông số ngắn`.
   - **Phải có cột `Trạng thái` với giá trị `Đang bán` (hoặc `Đã đăng`)**; thiếu cột này thì sản phẩm mới mặc định là **Nháp** và không hiện trên website.
   - **Cột `Tồn` chỉ để xem.** Khi nhập, cột này bị bỏ qua: dòng có `Tồn` khác tồn hiện tại thêm cảnh báo "Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê.", và sản phẩm **tạo mới** luôn có tồn 0 dù file ghi số nào. Đổi tồn bằng phiếu kho (nhập mua, xuất hủy, kiểm kê...) hoặc nhập tồn đầu kỳ từ file Excel qua khối "Tồn đầu kỳ" (mục "Chuyển sang kho có giá vốn" ở mục 4). File xuất từ bản cũ còn cột `Tồn lúc xuất` vẫn nhập được (cột này bị bỏ qua).
   - `Giá bán` ghi `Liên hệ` bật chế độ "Liên hệ báo giá" và giữ nguyên giá đã lưu; ghi số thì đặt giá và tắt chế độ này.
4. Thay **trang chính sách** và **bài viết** mẫu bằng nội dung thật. `purge:sample` xóa luôn các trang mẫu, nên phải tạo lại trong `/admin`, mục Pages, với đúng slug để liên kết ở chân trang không bị 404: `bao-hanh`, `doi-tra`, `giao-hang`, `bao-mat` (hiển thị tại `/chinh-sach/<slug>`). Bài viết tư vấn tạo ở mục Posts (hiển thị tại `/tu-van/<slug>`). Nội dung thật do chủ cửa hàng/luật sư duyệt; không để nội dung mẫu.
5. Điền site-settings đủ (mục 7).
6. Bỏ biến `SHOW_SAMPLE` khỏi môi trường production (xóa hẳn), deploy lại.
7. `pnpm check:launch` với `DATABASE_URL` production: phải **exit code 0** ("Sẵn sàng ra mắt"). Script cũng kiểm tra site-settings (kể cả `bank.bankId`, `bank.accountName`, `notifyEmail`) và biến môi trường `ZALO_BOT_TOKEN`, `ZALO_BOT_CHAT_ID`, `NEXT_PUBLIC_SITE_URL` (địa chỉ http/https tuyệt đối) có trong môi trường chạy lệnh (chỉ kiểm tra có hay không, không in giá trị): đặt chúng trong shell trước khi chạy. Nếu in danh sách vấn đề thì sửa từng mục rồi chạy lại. (`pnpm verify` với `DATABASE_URL` production gom luôn test và bước này.)
8. Đặt một đơn thử thật trên bản preview trước đó: chủ cửa hàng phải nhận tin Zalo Bot và email dự phòng phải đến (cả hai kênh).
9. Chỉ khi các bước trên đều đạt mới trỏ tên miền vào Vercel, đổi `NEXT_PUBLIC_SITE_URL` sang tên miền thật và deploy lại.

## 9. Sau ra mắt

- **Thông báo website bán hàng với Bộ Công Thương** (online.gov.vn) theo quy định về thương mại điện tử. Khi có xác nhận, điền `boCongThuongUrl` trong site-settings để chân trang hiện biểu tượng/liên kết đã thông báo.
- Theo dõi đơn đầu tiên, kiểm tra Zalo/email nhận đúng, kiểm tra sitemap và robots tại tên miền thật.
- Sao lưu DB định kỳ (Supabase có sao lưu theo gói); thử khôi phục một lần.
