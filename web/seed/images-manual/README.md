# Ảnh nhập tay

Bỏ ảnh sản phẩm vào thư mục này, đặt tên file theo SKU:

- `LGM-012.jpg` → ảnh chính của sản phẩm SKU `LGM-012`
- `LGM-012_2.jpg`, `LGM-012_3.png` → ảnh phụ

Nhận `.jpg .jpeg .png .webp .avif`, mỗi file ≤ 15 MB. Ảnh được tự chuẩn hóa thành 1000×1000 nền trắng.

Chạy trong thư mục `web`:

```
pnpm images:import                  # gắn ảnh cho sản phẩm chưa có ảnh
pnpm images:import --replace        # thay cả ảnh đã có
pnpm images:import D:\anh-nha-pp    # dùng thư mục khác
```

Sau đó khởi động lại `pnpm dev` để web hiện ảnh mới. Danh sách sản phẩm còn thiếu ảnh: `docs/anh-con-thieu.html`.
Ảnh trong thư mục này không được commit vào git.
