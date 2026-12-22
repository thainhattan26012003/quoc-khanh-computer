> Kế hoạch làm: `docs/superpowers/plans/2026-12-22-hop-thu-bot.md`. Kết quả thử với fanpage thật: `docs/zernio-spike.md`. Triển khai: `docs/deploy.md` mục 5b.

# Nghiên cứu: hộp thư chung và bot tự trả lời (Messenger, bình luận fanpage, chat trên web)

Ngày: 22/12/2026. Tài liệu này dùng để lập kế hoạch làm. Chủ đã chốt ngày 22/12/2026:
- Bot trả lời tin nhắn Messenger và bình luận dưới bài đăng của fanpage.
- Có bot trên web: tư vấn ngay trên web, chuyển sang Zalo cá nhân của bố để chốt.
- Trang "Hộp thư" trong quản trị gom tin nhắn Messenger, bình luận và chat trên web. Bố xem và trả lời ngay trên trang này, web gọi API để gửi.
- Zalo: bố giữ Zalo cá nhân, không mở Zalo OA, vì doanh nghiệp nhỏ. Tin Zalo không vào Hộp thư.
- Không làm Gmail và SMS.
- Bot không chạy từ 0:00 đến 5:00 giờ Việt Nam. Các giờ khác bot chạy.
- Khi bố trả lời tay, bot tạm dừng 12 giờ trên hội thoại đó.
- Khoảng 100 tin nhắn Messenger mỗi tháng.
- Ngoài danh sách ở mục E3, tạm thời chưa có loại câu nào cấm bot trả lời.

Cũng ngày 22/12, sau khi xem cách một nền tảng hộp thư đa kênh khác nối Facebook (nền tảng đó đi qua dịch vụ trung gian, không tự nối với Meta), tài liệu thêm cách nối fanpage qua Zernio (mục A2). Chủ có lúc đồng ý mở Zalo OA rồi đổi lại. Điều kiện của OA được giữ ở mục D2 để dùng nếu sau này đổi ý.

**Cách làm và ký hiệu**
- Tài liệu Meta và Zernio đọc trực tiếp trên trang của họ. Có một trang của Meta trả về bản tiếng Việt, câu trích từ trang đó là bản dịch.
- Trang tài liệu của Zalo (developers.zalo.me) chỉ hiện nội dung bằng JavaScript nên công cụ không đọc được. Trang tài liệu API của Pancake báo chứng chỉ hết hạn nên cũng không đọc được.
- **(nguồn thứ cấp)**: blog, SDK hoặc tài liệu của bên thứ ba.
- **(chưa xác nhận)**: người viết nhớ hoặc đoán theo cách các nền tảng thường làm, chưa thấy văn bản. Phải kiểm tra lại khi làm.
- **(suy ra)**: kết luận của người viết.
- Không ghi gì: đã đọc ở nguồn được dẫn.

---

## Tóm tắt

1. **Hộp thư chung làm được cho Messenger, bình luận và chat trên web.** Zalo cá nhân thì không: Zalo cá nhân không có API chính thức, và spec cấm dùng thư viện không chính thức.
2. **Có hai cách nối fanpage với web.** Cách thứ nhất là tự tạo app Meta. Cách này có thể phải chờ Meta duyệt app (App Review), vì tài liệu của Meta tự mâu thuẫn. Cách thứ hai là đi qua Zernio (tên cũ Late), một dịch vụ đã có app được Meta duyệt. Zernio miễn phí cho 2 tài khoản mạng xã hội đầu tiên, gồm cả hộp thư, webhook và API.
3. **Đề xuất đi qua Zernio trước.** Mã nối với Zernio nằm gọn trong một lớp nối kênh (mục E2), để khi cần thì đổi sang app Meta riêng mà không phải sửa bot hay Hộp thư.
4. **Trả lời từ Hộp thư đi dưới tên fanpage.** Trong 24 giờ kể từ tin cuối của khách thì gửi bình thường. Từ giờ thứ 24 đến hết ngày thứ 7 phải gắn tag Human Agent. Với app Meta riêng, tag này cần App Review. Qua Zernio thì chưa rõ có dùng được tag không. Quá 7 ngày thì không gửi được nữa.
5. **Bình luận:** bot trả lời công khai ngắn, kèm link sản phẩm. Khi cần tư vấn riêng, bot nhắn riêng cho người bình luận, mỗi bình luận được một tin, trong 7 ngày. Bình luận chê, khiếu nại thì bot không trả lời công khai mà chuyển cho bố.
6. **Bố trả lời trong app Meta Business Suite:** với app Meta riêng, Meta báo về mọi tin fanpage gửi đi, nên Hộp thư vẫn thấy. Qua Zernio thì chưa rõ, phải thử ở bước 0.
7. **Ban đêm (0:00 đến 5:00) bot không chạy.** Bật tin vắng mặt hẹn giờ của Meta Business Suite để khách biết tiệm đã nhận tin. Đề xuất thêm: lúc 5 giờ sáng, bot trả lời các tin nhắn và bình luận ban đêm chưa ai trả lời.
8. **Bot trên web dùng chung lõi với bot Messenger.** Ai cũng gọi được bot trên web, và mỗi câu trả lời tốn tiền AI, nên phải giới hạn số câu theo IP, theo phiên và theo ngày.
9. **Chi phí:** Zernio 0đ cho một fanpage. AI khoảng 2.000đ (Claude Haiku 5.5) đến 78.000đ (Claude Opus 5.5) cho mỗi 100 câu trả lời. Đề xuất mặc định Opus 5.5 với effort `low`, chấm trên 30 câu hỏi thật của khách.
10. **Thứ tự làm:** bước 0 thử Zernio → bot Messenger và Hộp thư → bình luận → bot trên web. Mỗi phần chạy và kiểm tra được riêng.

---

## A. Hai cách nối fanpage

### A1. Tự tạo app Meta: có thể phải App Review

- Trang tổng quan Messenger Platform ghi App Review "Not required if you only send and receive messages for your own Facebook Page" ([Meta](https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview.md)).
- Trang webhook của Messenger tách hai trường hợp: "Standard Access to receive notifications from people who have a role on your app" và "Advanced Access to receive notifications from your customers, people who do not have a role on your app. Requires App Review" ([Meta](https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks)).
- Trang về mức truy cập ghi Standard Access "is intended for apps that will only be used by people who have roles on them" ([Meta](https://developers.facebook.com/documentation/development/graph-api/overview/access-levels)).
- Một lập trình viên báo trên diễn đàn Meta rằng trước khi có quyền `pages_messaging` qua App Review, app chỉ nhắn được cho người có vai trò trên app **(nguồn thứ cấp)** ([Meta community](https://developers.facebook.com/community/threads/423413839738159/)).
- Advanced Access cần xác minh doanh nghiệp. Công ty có ĐKKD nên làm được. Hồ sơ App Review thường cần link chính sách bảo mật, hướng dẫn xóa dữ liệu và video quay màn hình **(chưa xác nhận)**.
- Quyền cần xin cho Messenger: `pages_messaging`, `pages_show_list`, `pages_manage_metadata`, `pages_read_engagement`, `business_management` ([Meta](https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview.md)). Bình luận cần thêm quyền ở mục C.

Ưu điểm: không qua bên thứ ba, không phụ thuộc giá của ai. Nhược điểm: có thể mất nhiều tuần chờ duyệt, hoặc bị từ chối **(suy ra)**.

### A2. Đi qua Zernio (tên cũ Late)

- **Tên:** getlate.dev nay chuyển hướng sang zernio.com, công ty ZERNIO SOFTWARE SL ở Tây Ban Nha. Trang của Zernio không ghi chuyện đổi tên.
- **Giá:** "Every feature is included on every account, nothing is gated behind a plan." 2 tài khoản mạng xã hội đầu tiên miễn phí, không cần thẻ, gồm 10.000 tin hộp thư mỗi tháng và toàn bộ API. Tài khoản thứ 3 đến 10 giá 6 USD mỗi tài khoản mỗi tháng. Tin gửi đi quá 10.000 tin mỗi tháng tính 1 USD cho 10.000 tin. Tin nhắn và bình luận đến thì miễn phí. Chưa có thẻ thì việc gửi dừng ở 10.000 tin mỗi tháng (lỗi 403 `message_allowance_exceeded`) ([Zernio](https://zernio.com/pricing)). Một fanpage là một tài khoản, nên tiệm dùng miễn phí.
- **Webhook:** "New comments, messages, and reviews pushed to your URL" ([Zernio](https://zernio.com/social-media-inbox)). Sự kiện `message.received` (tin nhắn đến), `comment.received` (bình luận mới), và `message.sent`, `message.delivered`, `message.failed` cho tin gửi đi. Bình luận Facebook đến theo thời gian thực ([Zernio messaging](https://docs.zernio.com/products/messaging.md), [Zernio comments](https://docs.zernio.com/products/comments.md)). Tạo webhook bằng `POST /webhooks`, Zernio trả về một khóa ký (signing secret) ([Zernio webhooks](https://docs.zernio.com/llms/api-v2/webhooks.txt)).
- **API (bản v1 trong tài liệu):**
  - Trả lời tin nhắn: `POST /v1/inbox/conversations/{conversationId}/messages`, thân có `accountId` và `message`, header `Idempotency-Key` tùy chọn.
  - Trả lời bình luận: `POST /v1/inbox/comments/{postId}`, thân có `accountId`, `commentId` và `message`. Không có `commentId` thì thành bình luận mới dưới bài.
  - Nhắn riêng cho người bình luận: `POST /v1/inbox/comments/{postId}/{commentId}/private-reply`. Mỗi bình luận một tin, trong 7 ngày.
- **Bản API:** bản v2 ở `https://api.zernio.com/v2`. Bản v1 không có tính năng mới sau 07/03/2027. Nên viết thẳng trên v2. Đường dẫn v2 chưa đọc **(chưa xác nhận)**.
- **Lịch sử:** khi nối, Zernio phát lại tối đa 500 hội thoại của tài khoản, không bắn webhook cho phần này. Danh sách bình luận qua API có thể trễ tới 10 phút so với webhook.
- **Giới hạn:** mỗi khóa API có hạn mức số request mỗi phút. Vượt hạn mức thì Zernio trả 429 kèm `Retry-After`. Tài liệu không ghi con số.
- **Chưa rõ, phải thử ở bước 0:**
  - Tin bố gửi từ app Meta Business Suite có được Zernio báo về không.
  - Zernio có cho gắn tag Human Agent khi trả lời sau 24 giờ không.
  - Header và cách kiểm tra chữ ký webhook.

Ưu điểm: không cần App Review, dùng được ngay, miễn phí. Nhược điểm: tin của khách đi qua thêm một công ty, và tiệm phụ thuộc vào giá và sự tồn tại của Zernio **(suy ra)**.

### A3. Pancake

Pancake là dịch vụ quản lý chat fanpage phổ biến ở Việt Nam. Trang giá có các gói Small (1 trang), Standard (3 trang), Business (6 trang), nhưng công cụ không đọc được giá ([Pancake](https://pancake.vn/pricing)). Trang tài liệu API báo chứng chỉ hết hạn nên không đọc được. Tài liệu không xét tiếp Pancake.

### A4. Đề xuất

1. Dùng Zernio trước, vì tiệm có một fanpage, không cần chờ Meta duyệt, và không mất tiền.
2. Viết mã nối kênh thành một lớp riêng (mục E2). Nếu Zernio đổi giá, ngừng dịch vụ, hoặc thiếu một việc tiệm cần (ví dụ tag Human Agent), thì làm app Meta riêng theo mục A1 và chỉ thay lớp này.
3. Nếu bước 0 cho thấy Zernio không nhận được tin hoặc bình luận của khách, thì chuyển sang app Meta riêng.

---

## B. Messenger: luật của Meta và chi tiết khi tự tạo app

Mục B3 áp dụng cho cả hai cách nối. Mục B1 và B2 chỉ áp dụng khi tự tạo app Meta.

### B1. Webhook của Meta

- **Bắt tay (GET):** so `hub.verify_token` với token đã cấu hình. Đúng thì trả lại `hub.challenge` với mã 200, sai thì trả 403.
- **Tin mới (POST):** header `X-Hub-Signature-256` chứa `sha256=` và HMAC-SHA256 của thân request, khóa là App Secret. Phải tính trên thân thô, không tính trên JSON đã parse lại **(nguồn thứ cấp)** ([Hookdeck](https://hookdeck.com/webhooks/platforms/guide-to-facebook-messenger-webhooks-features-and-best-practices)).
- **Gửi lại:** Meta chỉ coi mã 200 là thành công và gửi lại khi gặp mã khác, theo Hookdeck là trong tối đa 36 giờ **(nguồn thứ cấp)**. Mỗi tin phải lưu kèm `mid` (id tin của Meta) để bỏ qua tin trùng.
- **Trường cần đăng ký:** `messages`, `messaging_postbacks`, `message_echoes`, và `feed` cho bình luận (mục C1).

### B2. Biết ai đã gửi tin: `message_echoes`

- "This callback occurs when your page sends a message" ([Meta](https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/message-echoes)).
- Tin có `is_echo` và `app_id`. Từ Graph API v12.0, tin gửi từ hộp thư của Page (Meta Business Suite) mang `app_id` của app hộp thư Page.
- Send API nhận trường `metadata`, và tin vọng lại mang đúng chuỗi đó.

Cách phân biệt **(suy ra)**:
- `app_id` là app hộp thư Page: bố gửi từ app Meta Business Suite. Lưu vào Hộp thư, bot tạm dừng 12 giờ.
- `app_id` là app của tiệm, `metadata` là `bot`: tin của bot. Đã lưu lúc gửi, bỏ qua.
- `app_id` là app của tiệm, `metadata` là `hop-thu`: tin bố gửi từ Hộp thư. Đã lưu lúc gửi, bỏ qua.

### B3. Quy tắc gửi tin (cả hai cách nối)

Theo chính sách Messenger Platform ([Meta](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy.md)) và trang gửi tin ([Meta](https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages)):
- Cửa sổ trả lời là 24 giờ. Cửa sổ mở khi khách nhắn cho Page, bấm nút như Get Started, hoặc bình luận dưới bài đăng của Page.
- Tag Human Agent: "This tag extends the 24-hour response window to 7 days". Tag chỉ dành cho người trả lời tay, không cho bot. Với app Meta riêng, tag cần App Review và xác minh doanh nghiệp ([Meta](https://developers.facebook.com/documentation/development/features-reference/human-agent)).
- Gửi ngoài cửa sổ thì Meta trả lỗi mã `2018278` ("outside of allowed window") **(chưa xác nhận trên tài liệu Meta)**. Hộp thư phải bắt lỗi này và báo cho bố, không báo lỗi chung chung.
- "Automated bots must respond to any and all input from the user", trong vòng 30 giây. Khách gửi ảnh hay sticker thì bot vẫn phải đáp, ví dụ chuyển cho người.
- Bot phải cho khách biết đang nói chuyện với máy: ở đầu hội thoại, sau một quãng im lâu, và khi chuyển từ người sang bot.
- Page có cả bot và người trả lời thì phải cập nhật cài đặt phản hồi của bot trong Page Settings > Advanced Messaging.
- Khi Meta báo vi phạm chính sách, tiệm phải phản hồi hoặc sửa trong 7 ngày. Quá hạn thì bot có thể bị hạn chế gửi tin.

---

## C. Bình luận dưới bài đăng

Qua Zernio thì dùng sự kiện `comment.received` và các API ở mục A2. Các mục dưới là chi tiết khi tự tạo app Meta, cùng luật xử lý bình luận dùng cho cả hai cách.

### C1. Nhận bình luận (app Meta riêng)

- Webhook trường `feed` của Page báo bình luận mới với `item: comment`, `verb: add`. Dữ liệu có `comment_id`, `post_id`, `parent_id`, `from` (id, tên), `message`, `created_time` ([Meta](https://developers.facebook.com/docs/graph-api/webhooks/reference/page/)).
- Bình luận dưới bài quảng cáo cũng được báo, nhưng bài quảng cáo thì không.
- Để đăng ký webhook, một quản trị viên Page có quyền MODERATE phải cấp cho app quyền `pages_manage_metadata`.
- Bình luận của chính Page cũng về qua webhook này. Khi `from.id` là id của Page thì không trả lời **(suy ra)**.

### C2. Trả lời công khai (app Meta riêng)

- Gửi `POST /{comment-id}/comments` bằng token của Page. Cần quyền `pages_manage_engagement` và token của người có quyền MODERATE trên Page ([Meta](https://developers.facebook.com/docs/graph-api/reference/object/comments/), bản tiếng Việt). Người viết bình luận là Page ([Meta](https://developers.facebook.com/docs/pages-api/comments-mentions/)).
- Quyền đọc bình luận của khách cũng nằm trong App Review như mục A1 **(suy ra)**.

### C3. Nhắn riêng cho người bình luận (Private Replies)

Theo trang Private Replies ([Meta](https://developers.facebook.com/documentation/business-messaging/messenger-platform/discovery/private-replies.md)):
- "Only one message can be sent to the person who commented".
- "The message must be sent within 7 days from when the post or comment was created".
- App Meta riêng gửi `POST /PAGE-ID/messages` với `recipient` là `comment_id`, cần quyền `pages_messaging`.
- Khách trả lời tin này thì thành hội thoại Messenger bình thường **(suy ra)**.

### C4. Bot xử lý bình luận thế nào

Đề xuất **(suy ra)**:
- Hỏi giá, hỏi còn hàng, hỏi địa chỉ: bot trả lời công khai ngắn, kèm link sản phẩm.
- Cần tư vấn riêng, ví dụ cấu hình theo ngân sách hoặc khách để số điện thoại: bot nhắn riêng một tin, trả lời công khai "Cửa hàng đã nhắn riêng cho anh/chị", rồi chuyển cho bố nếu cần.
- Chê, khiếu nại, tranh cãi: bot không trả lời công khai. Bình luận chuyển sang `cho_nguoi` và báo bố.
- Chỉ gắn tên bạn bè, chỉ biểu tượng cảm xúc, quảng cáo rác: bot bỏ qua.
- Mỗi người chỉ được bot trả lời một lần trong một chuỗi bình luận, để bot không cãi qua lại.

---

## D. Zalo

### D1. Giữ Zalo cá nhân: không vào Hộp thư

- Zalo cá nhân không có API chính thức. Spec §3 cấm tự động hóa Zalo cá nhân bằng thư viện không chính thức như zca-js, vì Zalo có thể khóa tài khoản. Bố trả lời tin Zalo bằng tay như hiện nay.
- Có nền tảng đưa Zalo cá nhân vào hộp thư chung bằng cách giữ một phiên Zalo đăng nhập trên máy tính, và chính họ ghi kênh này là không chính thức. Cách đó vẫn mang rủi ro khóa tài khoản như trên **(suy ra)**.
- Web vẫn mở chat Zalo cá nhân của bố (`zalo.me/<sđt>`), và Zalo Bot vẫn báo đơn cho bố.
- Zalo Bot Platform không thay được: bot là một tài khoản riêng mà khách phải tự tìm, và gói Basic chỉ cho 50 người dùng mỗi bot **(nguồn thứ cấp)** ([SSD Nodes](https://www.ssdnodes.com/learn/lang/vi/zalo-bot-in-n8n-bot-token-oa-or-qr-login)).
- Bot trên web (mục F) phủ được một phần khách Zalo: khách được tư vấn trên web trước, rồi mới sang Zalo để chốt.

### D2. Nếu sau này mở Zalo OA

- OA phải được xác thực bằng ĐKKD. API chỉ có từ gói Tăng trưởng, khoảng 2.500.000đ/năm theo tra cứu ngày 13/12/2026 **(nguồn thứ cấp)** ([Quasa](https://quasa.io/vi/media/chon-goi-zalo-oa-the-nao-khi-api-chi-mo-tu-tang-truong)).
- OA trả lời được trong 7 ngày kể từ tương tác cuối của khách, 48 giờ đầu miễn phí **(nguồn thứ cấp)**.
- Webhook phải nằm trên domain đã xác thực với Zalo. Sự kiện khách nhắn chữ là `user_send_text` **(nguồn thứ cấp)** ([Jarvis](https://help.jarvis.cx/help/jarvis-helpdesk/user-guideline/zalo)).
- Refresh token của OA chỉ dùng được một lần. Nếu hai nơi cùng làm mới token thì một nơi làm OA mất kết nối, nên chỉ được một chỗ làm mới **(chưa xác nhận)**.
- Khi đó OA có thể vào Hộp thư như một kênh nữa.

---

## E. Thiết kế đề xuất

### E1. Luồng một tin nhắn hoặc bình luận

1. Webhook nhận sự kiện và kiểm tra chữ ký. Thiếu khóa ký trong cấu hình thì từ chối mọi request, không bỏ qua bước kiểm tra.
2. Lưu tin. Bỏ qua nếu id tin trên kênh đã có.
3. Trả 200 ngay.
4. Chạy bot sau khi đã trả lời request, bằng `after()` của Next.js (`next/server`, có trong `next` 16.4.6 của dự án).
5. Bot soạn câu trả lời, gửi qua lớp nối kênh, lưu tin đi.

Bot không chạy khi: đang 0:00 đến 5:00 giờ Việt Nam, bot đang tắt cho cả fanpage hoặc cho hội thoại đó, hội thoại đang tạm dừng sau khi bố trả lời tay, hoặc hội thoại đang `cho_nguoi`.

Meta bắt bot trả lời tin nhắn trong 30 giây, nên thời gian từ bước 1 tới bước 5 phải đo trên Vercel với model đã chọn (mục H).

### E2. Lớp nối kênh

Một module duy nhất biết Zernio hay Meta, ví dụ `web/src/lib/hop-thu/kenh/` **(suy ra)**:
- Đọc request webhook, kiểm tra chữ ký, trả về sự kiện đã chuẩn hóa: tin nhắn đến, bình luận mới, tin do tiệm gửi.
- Gửi trả lời tin nhắn, trả lời bình luận công khai, nhắn riêng cho người bình luận.
- Đổi lỗi của bên nối thành vài loại lỗi chung: ngoài cửa sổ trả lời, hết hạn mức, lỗi tạm thời.

Bot, Hộp thư và dữ liệu chỉ gọi module này. Làm bản Zernio trước. Bản Meta riêng chỉ làm khi cần (mục A4).

Mỗi lần gửi kèm một khóa chống gửi trùng (`Idempotency-Key` với Zernio), để gửi lại sau lỗi mạng không thành hai tin.

### E3. Lõi bot

Bot gọi Claude API với ba công cụ. Bot Messenger, bot bình luận và bot trên web dùng chung lõi này, chỉ khác luật trả lời theo kênh.
- `tim_san_pham`: tìm theo tên, hãng, danh mục. Trả về tên, giá, tình trạng (Còn hàng, Hết hàng, Đặt trước) và link. Hàm `getSearchItems` trong `web/src/lib/data/products.ts` đã trả `price: null` cho sản phẩm "Liên hệ báo giá", dùng lại được. Cần thêm tình trạng hàng.
- `thong_tin_cua_hang`: địa chỉ, hotline, giờ mở cửa, lấy từ `SiteSettings`.
- `chuyen_cho_nguoi`: đặt hội thoại sang `cho_nguoi` và báo bố qua Zalo Bot (`web/src/lib/notify/zaloBot.ts`).

Luật chung:
- Chỉ báo giá lấy từ `tim_san_pham`, luôn kèm link sản phẩm. Sản phẩm "Liên hệ báo giá" thì không nêu giá.
- Chỉ nói Còn hàng, Hết hàng hoặc Đặt trước. Không nói số lượng, theo spec §2.
- Không hứa giảm giá, không xác nhận đơn, không hứa ngày giao. Khách muốn mua thì gửi link sản phẩm để đặt trên web, hoặc chuyển cho người.
- Câu đầu tiên của mỗi hội thoại nói rõ đây là trợ lý tự động.
- Gặp ảnh, sticker, tin không có chữ, hoặc câu về bảo hành, đổi trả, giá sỉ, lắp máy theo ngân sách: chuyển cho người. Chủ chưa thêm loại câu nào khác.

### E4. Dữ liệu

Hai collection Payload mới **(suy ra)**:
- `conversations`: kênh (`messenger`, `binh_luan`, `web`), id hội thoại hoặc id khách bên nối kênh, tên hiển thị, bài đăng và bình luận gốc (với kênh `binh_luan`), trạng thái (`bot`, `cho_nguoi`, `xong`), lúc khách nhắn gần nhất, bot tạm dừng tới lúc nào, đã nhắn riêng cho bình luận này chưa.
- `messages`: hội thoại, chiều (`vao` hoặc `ra`), người gửi (`khach`, `bot`, `nguoi`), gửi từ đâu (`hop_thu`, `app_meta`, `bot`), nội dung, id tin trên kênh (duy nhất, để chống trùng), thời điểm.

Thêm vào `SiteSettings` một công tắc tắt bot cho toàn bộ.

Khóa API của Zernio, khóa ký webhook và khóa Claude API để trong biến môi trường của Vercel, không lưu vào cơ sở dữ liệu và không ghi ra log **(suy ra)**.

### E5. Trang "Hộp thư" trong quản trị

- Danh sách hội thoại của cả ba kênh, lọc theo kênh và trạng thái. Huy hiệu số hội thoại `cho_nguoi` trên menu trái, cùng kiểu huy hiệu đơn mới.
- Xem cả hội thoại. Bình luận hiện kèm bài đăng gốc và link mở bài trên Facebook.
- Nút bật tắt bot cho từng hội thoại, nút "Xong".
- Trả lời Messenger: ô nhập tin. Trang hiện còn bao lâu thì hết cửa sổ 24 giờ. Sau 24 giờ, trang chỉ gửi được nếu lớp nối kênh dùng được tag Human Agent. Nếu không, trang báo "Trả lời trong app Meta Business Suite" **(chưa xác nhận app Meta Business Suite còn gửi được sau 24 giờ)**.
- Trả lời bình luận: nút "Trả lời công khai" và nút "Nhắn riêng". Nút "Nhắn riêng" tắt khi đã nhắn riêng hoặc đã quá 7 ngày.
- Chat trên web: chỉ xem. Khách trên web thường đã rời trang, nên bố tiếp tục với họ qua Zalo **(suy ra)**.
- Trang tự tải lại danh sách mỗi vài giây. Vercel không giữ kết nối lâu, nên không dùng websocket **(suy ra)**.
- Làm như các màn hình quản trị khác: custom view của Payload, API dưới `/api/staff/*` trong `web/src/endpoints/staff/`.

### E6. Ban đêm, từ 0:00 đến 5:00

- Giờ tính theo Việt Nam (UTC+7). Máy chủ Vercel chạy giờ UTC, nên 0:00 đến 5:00 giờ Việt Nam là 17:00 đến 22:00 UTC.
- Bot không chạy. Tin nhắn và bình luận vẫn được lưu vào Hộp thư.
- Bật tin vắng mặt (away message) hẹn giờ 0:00 đến 5:00 trong Meta Business Suite để khách biết tiệm đã nhận tin **(nguồn thứ cấp)** ([Statusbrew](https://statusbrew.com/insights/setting-up-facebook-auto-replies)). Đây là tính năng của Meta, không phải bot. Luật của Meta bắt bot đáp mọi tin, nên có câu này thì bớt rủi ro bot im lặng ban đêm bị coi là vi phạm **(suy ra)**. Tắt instant reply của Meta, vì ban ngày bot đã trả lời câu đầu tiên.
- Đề xuất: lúc 5 giờ sáng, một cron chạy mỗi ngày một lần cho bot trả lời các tin nhắn và bình luận ban đêm chưa ai trả lời. Gói Vercel Hobby cho cron chạy mỗi ngày một lần (theo `docs/research-kho-ke-toan.md`), đủ cho việc này. Tin nhắn lúc 1 giờ sáng thì 5 giờ sáng vẫn còn trong cửa sổ 24 giờ.

### E7. Chỗ đặt webhook

- `/api` thuộc về Payload (ghi chú trong `web/src/app/(frontend)/search-index.json/route.ts`). Có hai cách: route của Next ngoài `/api`, ví dụ `web/src/app/webhooks/zernio/route.ts`, hoặc endpoint Payload trong `web/src/endpoints/`. Cách thứ nhất dễ đọc thân thô để kiểm tra chữ ký hơn **(suy ra)**.
- `web/src/proxy.ts` trả 404 cho đường dẫn danh mục không có thật. Phải kiểm tra `isUnknownCatalogPath` không chặn `/webhooks/...`.
- Webhook cần HTTPS công khai, nên khi phát triển phải dùng một đường hầm (tunnel) tới máy dev.

---

## F. Bot trên web

- Một khung chat trên web, có trên trang sản phẩm và các trang khác. Khung chat gọi một route của Next ngoài `/api`, ví dụ `web/src/app/chat/route.ts`, chạy cùng lõi bot ở mục E3.
- Bot trên web không chốt đơn. Khi khách muốn mua hoặc cần người, bot đưa nút mở Zalo của bố, kèm tóm tắt câu hỏi đã sao chép sẵn, giống cách nút "Mua ngay / Tư vấn" đang làm (spec §3).
- Từ 0:00 đến 5:00, khung chat báo bot đang nghỉ và đưa nút mở Zalo.
- Mỗi hội thoại trên web được lưu vào Hộp thư với kênh `web` để chủ đọc lại.
- **Chống lạm dụng:** ai cũng gọi được route này, và mỗi câu trả lời tốn tiền AI. Cần giới hạn số câu theo IP, theo phiên và tổng số câu mỗi ngày. Hết hạn mức thì khung chat chỉ đưa nút Zalo **(suy ra)**.
- Khung chat ghi rõ đây là trợ lý tự động, và nội dung chat được lưu và xử lý bằng AI.
- Khung chat không được làm chậm trang. Chỉ tải mã của khung chat khi khách bấm mở **(suy ra)**. Spec có ngưỡng LCP cho trang chủ, và `perf.spec` phải vẫn đạt.

---

## G. Bước 0: thử Zernio trước khi làm

1. Tạo tài khoản Zernio. Người quản trị fanpage nối fanpage vào Zernio, đăng nhập Facebook trong luồng của Zernio.
2. Tạo webhook trỏ về một đường hầm tới máy dev. Lưu khóa ký vào `web/.env.local`.
3. Dùng một tài khoản Facebook không quản trị fanpage: nhắn cho fanpage và bình luận dưới một bài đăng. Ghi lại webhook có về không và sau bao lâu.
4. Qua API, trả lời tin nhắn, trả lời bình luận công khai và nhắn riêng cho người bình luận. Kiểm tra khách nhận được, và các tin này có hiện trong app Meta Business Suite không.
5. Bố trả lời một tin trong app Meta Business Suite. Ghi lại Zernio có báo về không, và báo bằng sự kiện nào.
6. Ghi lại đường dẫn API v2 thật, header chữ ký webhook, và Zernio có cho gắn tag Human Agent không.

Nếu bước 3 hoặc bước 4 không được, chuyển sang app Meta riêng (mục A1). Khi đó làm lại các bước trên với app Meta, và xin App Review nếu tài khoản ở bước 3 không nhắn được.

---

## H. Chi phí

| Khoản | Chi phí mỗi tháng |
|---|---|
| Zernio, một fanpage | 0đ (miễn phí 2 tài khoản đầu, 10.000 tin gửi đi mỗi tháng) |
| Claude API | 2.000đ đến 78.000đ cho mỗi 100 câu trả lời, tùy model, bảng dưới |

Số bình luận và số câu chat trên web chưa biết. Hạn mức theo ngày ở mục F giữ chi phí bot trên web trong giới hạn.

Ước tính Claude API cho một câu trả lời, giả định:
- 4.500 token đầu vào: luật cho bot, thông tin tiệm, kết quả tra sản phẩm, lịch sử hội thoại.
- 600 token đầu ra, gồm cả phần suy nghĩ.
- Không có cache. Tin của khách thưa nên cache 5 phút ít khi trúng **(suy ra)**.
- Giá niêm yết API của Anthropic theo danh sách ngày 03/11/2026, tạm tính 26.000đ/USD.

| Model | Giá vào / ra (USD cho 1 triệu token) | Một câu trả lời | 100 câu |
|---|---|---|---|
| Claude Haiku 5.5 (`claude-haiku-5-5`) | 0,10 / 0,50 | khoảng 20đ | khoảng 2.000đ |
| Claude Sonnet 5.5 (`claude-sonnet-5-5`) | 2 / 10 | khoảng 390đ | khoảng 39.000đ |
| Claude Opus 5.5 (`claude-opus-5-5`) | 4 / 20 | khoảng 780đ | khoảng 78.000đ |

Với 100 tin nhắn mỗi tháng, cả ba model đều dưới ngân sách 500.000đ/tháng, nên giá không quyết định. Đề xuất:
1. Mặc định dùng Claude Opus 5.5 với effort `low`, vì việc ở đây là chat ngắn.
2. Chạy 30 câu hỏi thật qua bot. Chấm từng câu: đúng giá, đúng tình trạng, chuyển cho người đúng lúc, trả lời dưới 30 giây.
3. Nếu Opus 5.5 trả lời đúng nhưng chậm quá 30 giây, chủ quyết có đổi sang Sonnet 5.5 hoặc Haiku 5.5 hay không, sau khi chạy lại cùng 30 câu.

---

## I. Rủi ro

- **Zernio đổi giá, đổi API hoặc ngừng dịch vụ:** dịch vụ vừa đổi tên, và bản API v1 ngừng nhận tính năng mới sau 07/03/2027. Lớp nối kênh (mục E2) giới hạn phần phải sửa. Đường dự phòng là app Meta riêng.
- **Tin của khách đi qua Zernio:** ngoài Meta và Anthropic, thêm một công ty ở Tây Ban Nha giữ nội dung tin nhắn và bình luận. Cần ghi trong chính sách bảo mật của web **(suy ra)**.
- **App Review (chỉ khi dùng app Meta riêng):** có thể kéo dài hoặc bị từ chối. Trong lúc chờ, bố vẫn trả lời trong app Meta Business Suite.
- **Bot nói sai giá hoặc hứa sai:** bot chỉ lấy giá qua công cụ và luôn kèm link. Luật ở mục E3 chặn việc hứa giảm giá và chốt đơn. Hộp thư lưu hết để chủ đọc lại.
- **Bot trả lời công khai sai chỗ:** bình luận chê hoặc khiếu nại thì bot chuyển cho bố, không trả lời công khai (mục C4).
- **Trả lời trùng:** bên nối kênh gửi lại sự kiện khi không nhận được 200. Chống bằng id tin duy nhất khi nhận và khóa chống gửi trùng khi gửi.
- **Quá 30 giây:** đo thời gian thật với model đã chọn (mục H).
- **Bot và bố cùng trả lời một lúc:** bot tạm dừng 12 giờ khi thấy tin do người của tiệm gửi. Nếu Zernio không báo tin bố gửi từ app Meta Business Suite (bước 0), bố nên trả lời từ Hộp thư.
- **Bot trên web bị gọi liên tục:** giới hạn ở mục F.
- **Dữ liệu cá nhân:** tin nhắn, bình luận và chat của khách được gửi sang Anthropic để soạn câu trả lời. Cần ghi điều này trong chính sách bảo mật của web và hỏi kế toán hoặc luật sư về quy định bảo vệ dữ liệu cá nhân **(suy ra)**.

---

## J. Việc còn lại

Việc chủ cần làm:
1. Ở bước 0, người quản trị fanpage cùng dev nối fanpage vào Zernio.
2. Gom khoảng 30 câu hỏi thật của khách, lấy từ Messenger, bình luận và Zalo. Bỏ số điện thoại và tên khách trước khi đưa cho dev.
3. Xác minh doanh nghiệp trên Meta chỉ cần nếu chuyển sang app Meta riêng hoặc cần tag Human Agent. Chưa cần làm bây giờ.

Câu hỏi còn mở:
1. Chủ có chấp nhận để tin nhắn và bình luận của khách đi qua Zernio không (mục I)?

---

## Nguồn

- Meta, Overview for the Messenger Platform: https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview.md
- Meta, Webhooks for Messenger Platform: https://developers.facebook.com/documentation/business-messaging/messenger-platform/webhooks
- Meta, Access levels: https://developers.facebook.com/documentation/development/graph-api/overview/access-levels
- Meta, Messenger Platform and IG Messaging API policy: https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy.md
- Meta, Send a Message: https://developers.facebook.com/documentation/business-messaging/messenger-platform/send-messages
- Meta, Human Agent: https://developers.facebook.com/documentation/development/features-reference/human-agent
- Meta, message_echoes: https://developers.facebook.com/docs/messenger-platform/reference/webhook-events/message-echoes
- Meta, Page webhooks reference (`feed`): https://developers.facebook.com/docs/graph-api/webhooks/reference/page/
- Meta, Comments (Graph API reference): https://developers.facebook.com/docs/graph-api/reference/object/comments/
- Meta, Comments and mentions (Pages API): https://developers.facebook.com/docs/pages-api/comments-mentions/
- Meta, Private Replies: https://developers.facebook.com/documentation/business-messaging/messenger-platform/discovery/private-replies.md
- Meta community, lỗi nhắn tin khi chưa có quyền: https://developers.facebook.com/community/threads/423413839738159/
- Zernio, bảng giá: https://zernio.com/pricing
- Zernio, hộp thư mạng xã hội: https://zernio.com/social-media-inbox
- Zernio, tin nhắn: https://docs.zernio.com/products/messaging.md
- Zernio, bình luận: https://docs.zernio.com/products/comments.md
- Zernio, API tin nhắn: https://docs.zernio.com/core/messages
- Zernio, webhook (API v2): https://docs.zernio.com/llms/api-v2/webhooks.txt
- Pancake, bảng giá: https://pancake.vn/pricing
- Hookdeck, Facebook Messenger webhooks: https://hookdeck.com/webhooks/platforms/guide-to-facebook-messenger-webhooks-features-and-best-practices
- Statusbrew, trả lời tự động trên Facebook: https://statusbrew.com/insights/setting-up-facebook-auto-replies
- SSD Nodes, Zalo Bot trong n8n: https://www.ssdnodes.com/learn/lang/vi/zalo-bot-in-n8n-bot-token-oa-or-qr-login
- Quasa, chọn gói Zalo OA: https://quasa.io/vi/media/chon-goi-zalo-oa-the-nao-khi-api-chi-mo-tu-tang-truong
- Jarvis Helpdesk, kết nối Zalo OA: https://help.jarvis.cx/help/jarvis-helpdesk/user-guideline/zalo
- Ghi chú tra cứu Zalo ngày 13/12/2026: `docs/spec.md` §3
