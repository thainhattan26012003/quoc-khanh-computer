# Quốc Khánh Computer

Website bán hàng và trang quản trị cho cửa hàng máy tính Quốc Khánh Computer (Đà Nẵng): laptop, PC, linh kiện, màn hình, gear, phụ kiện mạng. Khách đặt hàng không cần tài khoản, thanh toán COD hoặc chuyển khoản VietQR. Đơn mới được báo cho chủ cửa hàng qua Zalo Bot, có email dự phòng.

Trạng thái: **đợt 1 đã xong mã nguồn, chưa deploy**. Chi tiết ở [docs/BAO-CAO-DOT-1.md](docs/BAO-CAO-DOT-1.md).

## Công nghệ

- Next.js 16 + React 19, Payload CMS 3 chạy chung trong Next.js (trang quản trị `/admin`)
- Postgres (Supabase khi chạy thật), ảnh lưu trên Supabase Storage qua S3
- Email: Resend. Báo đơn: Zalo Bot
- Test: Vitest (unit, tích hợp), Playwright (e2e, hiệu năng, a11y)
- Host dự kiến: Vercel, Root Directory = `web`

## Cấu trúc

```
docs/            Đặc tả, thiết kế, kế hoạch, báo cáo, hướng dẫn deploy
web/             Ứng dụng Next.js + Payload
  src/app/       (frontend) trang cho khách, (payload) admin và API
  src/collections, src/globals   Schema Payload (sản phẩm, đơn, kho, ...)
  src/lib/       Nghiệp vụ: giỏ hàng, đặt hàng, Excel, báo đơn, dữ liệu mẫu
  src/migrations/ Migration DB cho production
  scripts/       Seed/xóa dữ liệu mẫu, kiểm tra ra mắt, nhập ảnh
  seed/          Dữ liệu mẫu ~300 sản phẩm (gắn cờ isSample)
  tests/         Unit, tích hợp, e2e
```

Các trang chính cho khách: trang chủ, danh mục có bộ lọc, `/san-pham/<slug>`, `/tim-kiem`, `/gio-hang`, `/dat-hang`, `/tra-don`, `/build-pc`, `/tu-van`, `/chinh-sach/<slug>`. Khu thao tác nhanh cho nhân viên: `/nhanh/tao-don` (tạo đơn Zalo, đơn tại quầy) và `/nhanh/excel` (xuất/nhập sản phẩm hàng loạt).

## Chạy trên máy

Cần Node `^22.23.5 || ^24.22.3`, pnpm 9 trở lên, Docker.

```bash
cd web
docker compose -f docker-compose.test.yml up -d   # Postgres dev (cổng 54328) và test (cổng 54329)
cp .env.example .env.local                         # điền DATABASE_URL, PAYLOAD_SECRET, NEXT_PUBLIC_SITE_URL, SHOW_SAMPLE=1
pnpm install
pnpm seed:sample                                   # nạp dữ liệu mẫu
pnpm dev                                           # http://localhost:3000, admin ở /admin
```

Ý nghĩa từng biến môi trường: [docs/deploy.md, mục 2](docs/deploy.md#2-biến-môi-trường). Không commit `.env.local`.

## Kiểm tra

| Lệnh (trong `web`) | Việc làm |
|---|---|
| `pnpm test:unit` | Test đơn vị |
| `pnpm test:int` | Test tích hợp với DB test |
| `pnpm test:e2e` | E2E và đo hiệu năng trên bản build production |
| `pnpm check:migrations` | Chạy migration trên DB rỗng để kiểm chứng |
| `pnpm verify:code` | Gom tất cả các lệnh trên. Dùng lệnh này trên máy dev |
| `pnpm check:launch` | Cổng ra mắt: chặn nếu còn dữ liệu mẫu hoặc thiếu cài đặt cửa hàng. Chỉ chạy với DB production |

## Deploy và ra mắt

Làm theo [docs/deploy.md](docs/deploy.md): Supabase, migration, Vercel, Resend, Zalo Bot, tài khoản admin đầu tiên, rồi cổng ra mắt. **Không mở web cho khách khi còn dữ liệu mẫu**: phải `purge:sample`, nhập Excel sản phẩm thật và `check:launch` đạt trước khi trỏ tên miền.

## Tài liệu

- [docs/spec.md](docs/spec.md): đặc tả yêu cầu
- [docs/design-plan.md](docs/design-plan.md): hướng thiết kế giao diện
- [docs/BAO-CAO-DOT-1.md](docs/BAO-CAO-DOT-1.md): báo cáo đợt 1
- [docs/deploy.md](docs/deploy.md): triển khai và cổng ra mắt
- [docs/zalo-bot-spike.md](docs/zalo-bot-spike.md): thử nghiệm Zalo Bot
- [docs/assets-needed.md](docs/assets-needed.md), [docs/anh-con-thieu.csv](docs/anh-con-thieu.csv): tài nguyên và ảnh sản phẩm còn thiếu
