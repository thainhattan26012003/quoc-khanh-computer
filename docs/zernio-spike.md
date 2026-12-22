# Zernio spike: thử Hộp thư với fanpage thật

Mục đích: kiểm tra Zernio nhận tin nhắn, bình luận và gửi trả lời ra fanpage đúng như mã trong `web/src/lib/inbox/` giả định. Cần người quản trị fanpage. Không cần chạy gì khác của web.

> Không dán khóa API hay khóa ký vào chat, email hay commit. Script không in chúng.

## 1. Chuẩn bị (chủ cửa hàng làm)

1. Tạo tài khoản ở zernio.com, nối fanpage Facebook của cửa hàng (cấp quyền nhắn tin và bình luận).
2. Tạo **API key** trong trang cài đặt của Zernio. Sao chép.
3. Tạo hoặc mở file `web/.env.local` (không commit), thêm:

   ```
   ZERNIO_API_KEY=<API key>
   ```

4. Lấy id fanpage:

   ```
   node web/scripts/zernio-spike.mjs --accounts
   ```

   Script in `id`, `platform`, `displayName`, `status` của từng tài khoản. Chọn dòng `facebook` của fanpage, thêm vào `web/.env.local`:

   ```
   ZERNIO_ACCOUNT_ID=<id>
   ```

## 2. Mở đường vào máy bạn và tạo webhook

1. Cửa sổ 1: mở đường hầm công khai tới cổng 3297:

   ```
   cloudflared tunnel --url http://localhost:3297
   ```

   Sao chép địa chỉ `https://….trycloudflare.com` được in ra.

2. Cửa sổ 2: tạo webhook (script ghi khóa ký vào dòng `ZERNIO_WEBHOOK_SECRET=` trong `web/.env.local`, không in ra):

   ```
   node web/scripts/zernio-spike.mjs --webhook https://….trycloudflare.com/
   ```

   Script in `webhook id`. Webhook nhận ba sự kiện: `message.received`, `message.sent`, `comment.received`.

3. Cửa sổ 2: bắt đầu nghe:

   ```
   node web/scripts/zernio-spike.mjs --listen 3297
   ```

   Mỗi sự kiện in một dòng: giờ, `type`, chữ ký ĐÚNG hay SAI, và với `message.sent` có thêm `sentVia`. Nội dung đầy đủ ghi vào `web/tests/fixtures/zernio/raw/<type>-<n>.json` (không commit).

Nếu chữ ký SAI với mọi sự kiện: ghi lại, không tiếp tục (khóa ký hoặc cách tính chưa đúng).

## 3. Các phép thử

Dùng một tài khoản Facebook cá nhân khác làm "khách". Lấy `conversationId` và `commentId` từ file trong `raw/` (trường `data.conversation.id` của tin nhắn; `data.object.id` của bình luận). Mỗi lệnh gửi in `Idempotency-Key`, mã HTTP và thân trả về.

| Bước | Việc làm | Lệnh | Ghi vào dòng (mục 4) |
|---|---|---|---|
| 1 | Khách nhắn fanpage. Ghi có webhook không, sau bao lâu | (chỉ cần `--listen` đang chạy) | 1 |
| 2 | Khách bình luận dưới một bài của fanpage. Ghi có webhook không | (như trên) | 2 |
| 3a | Gửi tin vào hội thoại vừa có | `node web/scripts/zernio-spike.mjs --send <conversationId> "Thử tin"` | 3a, 8 |
| 3b | Trả lời công khai bình luận | `node web/scripts/zernio-spike.mjs --reply-comment <commentId> "Thử trả lời"` | 3b, 7 |
| 3c | Nhắn riêng cho người bình luận | `node web/scripts/zernio-spike.mjs --private-reply <commentId> "Thử nhắn riêng"` | 3c, 9 |
| 4 | Trong app Meta Business Suite, tự gõ trả lời khách; và trên Facebook, dùng tài khoản fanpage trả lời một bình luận | (chỉ xem `--listen`) | 4, 10 |
| 5 | Hội thoại cũ hơn 24 giờ (khách không nhắn lại): gửi kèm tag | `node web/scripts/zernio-spike.mjs --human-agent <conversationId> "Thử tag"` | 5, 11 |
| 6 | Hội thoại cũ hơn 7 ngày: gửi thường (lỗi 4xx cố định) | `node web/scripts/zernio-spike.mjs --send <conversationId> "Thử ngoài cửa sổ"` | 6 |
| 7 | Chạy lại đúng lệnh của bước 6 kèm khóa đã in ở lần đó | `node web/scripts/zernio-spike.mjs --send <conversationId> "Thử ngoài cửa sổ" --key <Idempotency-Key đã in ở bước 6>` | 12 |
| 8 | Trong Meta Business Suite bật tin nhắn vắng mặt với đúng câu `AWAY_MESSAGE` (`web/src/lib/inbox/copy.ts`), tạm hẹn giờ quanh lúc thử; khách nhắn fanpage trong giờ đó | (chỉ xem `--listen`) | 13 |
| 9 | Sau bước 3b, xem sự kiện vọng lại câu trả lời bình luận gửi qua API | (chỉ xem `--listen`) | 14 |

Với mỗi lần gửi ở 3a, 3b, 3c: kiểm khách có nhận được không, có hiện trong app Meta Business Suite không, xem dòng `message.sent` (hoặc `comment.received`) Zernio báo về sau đó trong `--listen`, và chép **tên trường chứa id trong thân trả về** (mã gọi Zernio đang đọc `messageId` khi gửi tin, `id` khi trả lời bình luận, `messageId` khi nhắn riêng).

Bước 7: ghi Zernio trả lại đúng lỗi của bước 6 hay làm khác. Nếu tình cờ gặp lỗi 5xx hoặc hết giờ ở bước nào khác, chạy lại lệnh đó với `--key` cũ và ghi thêm vào dòng 12 (khách nhận một hay hai tin).

Sau khi xong, xóa webhook thử trong trang Zernio nếu không dùng nữa.

## 4. Kết quả

| # | Kiểm tra | Kết quả |
|---|---|---|
| 1 | Webhook tin nhắn (`message.received`) về không, sau bao lâu | |
| 2 | Webhook bình luận (`comment.received`) về không | |
| 3a | Gửi tin qua API: khách nhận không, hiện trong Meta Business Suite không; tên trường id trong thân trả về (`messageId`?) | |
| 3b | Trả lời bình luận qua API: khách thấy không, hiện trong Meta Business Suite không; tên trường id trong thân trả về (`id`?) | |
| 3c | Nhắn riêng qua API: khách nhận không, hiện trong Meta Business Suite không; tên trường id trong thân trả về (`messageId`?) | |
| 4 | Bố trả lời trong app Meta Business Suite: có `message.sent` không, `sentVia` là gì | |
| 5 | `--human-agent` trên hội thoại cũ hơn 24 giờ: thành công hay lỗi gì (mã HTTP, thân) | |
| 6 | `--send` trên hội thoại cũ hơn 7 ngày (và ngoài 24 giờ): mã HTTP và thân lỗi chính xác | |
| 7 | `id` trả về của `POST /comments/{id}/replies` so với `data.object.id` của sự kiện vọng lại lời trả lời đó: cùng chuỗi hay khác định dạng | |
| 8 | `sentVia` của `message.sent` sau mỗi lần gửi qua API: gửi tin (3a) | |
| 9 | `sentVia` của `message.sent` sau nhắn riêng (3c) | |
| 10 | Trả lời gõ trong app Meta Business Suite có đến dưới dạng `message.sent` không (kèm `sentVia`); trả lời bình luận gõ trực tiếp trên Facebook bằng tài khoản fanpage có đến dưới dạng `comment.received` với `from.isOwner: true` không | |
| 11 | `--human-agent` có được chấp nhận trên hội thoại cũ hơn 24 giờ không (đối chiếu dòng 5, ghi rõ tuổi hội thoại) | |
| 12 | Chạy lại lệnh của dòng 6 với cùng `Idempotency-Key`: Zernio trả lại đúng lỗi cũ hay xử lý lại (mã và thân giống hay khác). Nếu gặp 5xx hoặc hết giờ: gửi lại thật hay phát lại lỗi (khách nhận mấy tin) | |
| 13 | Tin vắng mặt của Meta có về qua `message.sent` không, `sentVia` là gì, chữ có đúng y `AWAY_MESSAGE` không (kể cả khoảng trắng, dấu câu) | |
| 14 | Bình luận bot gửi qua API có về `comment.received` với `from.isOwner: true` và đúng y chữ đã gửi không | |

(Dòng 7 đến 14 là các điểm rà soát thêm. Dòng 11 và 5 cùng một phép thử, ghi một lần rồi chép sang dòng kia.)

## 5. Sau khi chạy xong

Nếu một kết quả khác điều mã đang giả định, người làm mã sửa như sau:

- **Dòng 3a–3c (tên trường id):** nếu khác `messageId` / `id` / `messageId`, sửa `need(r.…)` trong `createZernioApi` ở `zernio.ts`.
- **Dòng 6 (lỗi ngoài cửa sổ) hoặc dòng 5, 12 (lỗi và gửi lại):** sửa `classifyError` trong `web/src/lib/inbox/social/zernio.ts` và test của nó. Hiện mã coi 403 `message_allowance_exceeded` là `quota`, 400 của nhắn riêng là `private_reply_used`, thân có `2018278` hoặc "outside … window" là `outside_window`, còn 408, 429, 5xx và lỗi mạng là `temporary`. Nếu thân lỗi thật khác, đổi điều kiện cho khớp.
- **Dòng 7 (id trả lời bình luận):** nếu `id` trả về khác `data.object.id` của sự kiện vọng, sửa cách khớp tin vọng trong `web/src/lib/inbox/ingest.ts` và `web/src/lib/inbox/store.ts` (so sánh theo cùng một dạng id, hoặc chuẩn hóa trước khi so).
- **Dòng 8, 9, 4, 10 (`sentVia`):** mã coi `message.sent` có `sentVia: 'api'` là tin vọng của bot (không lưu trùng, không tạm dừng bot), còn các giá trị khác là bố trả lời tay và tạm dừng bot 12 giờ. Nếu nhắn riêng hay tin gửi qua API ra giá trị khác `'api'`, thêm giá trị đó vào nhánh tin vọng của bot trong `ingest.ts`. Nếu tin gõ trong Meta Business Suite cũng ra `'api'`, hoặc không đến dưới dạng `message.sent`, báo lại: cách nhận biết bố trả lời tay phải đổi.
- **Dòng 4, 10 (`sentVia` của tin gõ trong Meta Business Suite):** nếu tin bố gõ trong Meta Business Suite mang `sentVia: 'human'`, đổi `ingest.ts` để chỉ tạm dừng bot khi `sentVia` là `'human'` (các giá trị khác không phải bố trả lời tay), thêm test.
- **Dòng 13 (tin vắng mặt):** mã bỏ qua `message.sent` có chữ (sau khi bỏ khoảng trắng hai đầu) đúng bằng `AWAY_MESSAGE`: không lưu, không tạm dừng bot. Nếu Meta gửi chữ khác đi (thêm tên trang, đổi dấu câu), sửa `AWAY_MESSAGE` cho khớp đúng chữ Meta gửi, hoặc sửa cách so trong `ingest.ts`. Nếu tin vắng mặt có `sentVia` riêng, nhận biết bằng `sentVia` thay vì so chữ.
- **Dòng 10, 14 (bình luận của chính trang):** nếu trả lời gõ trên Facebook không đến với `from.isOwner: true`, sửa cách nhận biết bình luận của chủ trang trong `ingest.ts` (`parseZernioEvent` đang đọc `from.isOwner`). Nếu bình luận bot gửi qua API vọng về với chữ khác chữ đã gửi (bị cắt, đổi khoảng trắng hay link), sửa cách khớp tin vọng trong `attachEcho` (`web/src/lib/inbox/store.ts`); nếu không, mỗi câu bot trả lời bình luận sẽ bị coi là bố trả lời và tạm dừng bot 12 giờ.
- **Dòng 3a đến 3c (khách không nhận được):** dừng, không làm tiếp các task gửi tin; báo lại mã HTTP và thân.

Sau đó: sao các file từ `web/tests/fixtures/zernio/raw/` sang `web/tests/fixtures/zernio/`, thay tên thật bằng `Khách Thử`, số điện thoại và id thật bằng giá trị giả, cập nhật `web/tests/fixtures/zernio/README.md` (nguồn, ngày), chạy lại unit test.

## Kết luận

Chưa xác định (chờ chạy thử với fanpage thật).
