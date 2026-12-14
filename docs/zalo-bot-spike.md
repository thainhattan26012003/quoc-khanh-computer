# Zalo Bot spike: kiểm tra kênh báo đơn

Mục đích: xác định Zalo Bot có gửi tin đơn hàng cho chủ cửa hàng ổn định hay không, để chọn `NOTIFY_PRIMARY` (`zalo_bot` hoặc `telegram`) cho Task 6.

> Lưu ý: định dạng API trong script (`POST https://bot-api.zaloplatforms.com/bot{TOKEN}/sendMessage`, body `{ chat_id, text }`) cần kiểm tra lại theo tài liệu chính thức tại bot.zaloplatforms.com/docs trước khi chạy.

## 1. Tạo bot (chủ cửa hàng làm)

1. Đăng nhập bot.zaloplatforms.com bằng tài khoản Zalo cá nhân đã xác minh.
2. Tạo bot mới, đặt tên bot dễ nhận (ví dụ: "Đơn hàng cửa hàng").
3. Sao chép **token** của bot.
4. Không dán token vào chat, email hay commit lên git.

## 2. Lấy chat_id

1. Mở Zalo, tìm bot vừa tạo và nhắn cho bot một tin bất kỳ (ví dụ: "hello").
2. Tạo file `web/.env.local` (file này không commit) với nội dung:

   ```
   ZALO_BOT_TOKEN=<token>
   ```

3. Chạy:

   ```
   node web/scripts/zalo-bot-spike.mjs --updates
   ```

4. Script in ra dòng `chat_id: <số> · người gửi: <tên>`. Ghi lại `chat_id` của chủ cửa hàng và thêm vào `web/.env.local`:

   ```
   ZALO_BOT_CHAT_ID=<chat_id>
   ```

Nếu script báo "Chưa thấy tin nhắn nào", hãy nhắn lại cho bot rồi chạy lại lệnh.

## 3. Chạy thử

```
node web/scripts/zalo-bot-spike.mjs
```

Script gửi tin `[Thử] Đơn #TEST lúc <giờ>` và in ra:

- `HTTP`: mã HTTP trả về
- `ok`: giá trị field `ok` trong response
- `error_code` và `description` nếu có

Kết quả đạt khi `ok: true` và chủ cửa hàng nhận được tin trong Zalo. Script không in token hay URL đầy đủ.

Thoát với mã 1 nếu thiếu biến môi trường hoặc `ok` khác `true`.

## 4. Các mốc cần thử

Trong thời gian thử, chủ cửa hàng **không nhắn gì cho bot** (để kiểm tra bot có còn quyền gửi tin khi không có tương tác mới hay không).

| Mốc | Việc cần làm |
|---|---|
| Ngày 0 | Chạy script, ghi kết quả |
| Sau 3 ngày | Chạy lại script, không nhắn bot trước đó |
| Sau 8 ngày | Chạy lại script, không nhắn bot trước đó |
| Gửi vào nhóm | Thêm bot vào một nhóm Zalo, lấy chat_id của nhóm (`--updates`), chạy script với chat_id đó |

Ghi mã lỗi nếu có. Các mã cần chú ý: 422 (dữ liệu không hợp lệ hoặc ngoài cửa sổ được phép gửi), 429 (gửi quá nhiều).

## 5. Kết quả

| Ngày chạy | HTTP | ok | Mã lỗi | Ghi chú |
|---|---|---|---|---|
| Ngày 0 | | | | |
| Sau 3 ngày không nhắn bot | | | | |
| Sau 8 ngày không nhắn bot | | | | |
| Gửi vào nhóm | | | | |

## Kết luận

Kết luận NOTIFY_PRIMARY: chưa xác định (chờ chạy thử)

Quy tắc chọn: nếu bot vẫn gửi được sau 8 ngày không nhắn, chọn `zalo_bot`. Nếu bot không gửi được sau 8 ngày, chọn `telegram`.
