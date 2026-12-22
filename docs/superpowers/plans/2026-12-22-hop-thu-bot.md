# Hộp thư và bot tự trả lời: kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tin nhắn Messenger, bình luận fanpage và chat trên web về một trang "Hộp thư" trong quản trị; bot trả lời trước bằng giá và tình trạng hàng thật, câu khó thì chuyển cho bố.

**Architecture:** Zernio đẩy sự kiện về một endpoint Payload ký theo Standard Webhooks. Endpoint lưu sự kiện vào hai collection mới (`conversations`, `inbox-messages`), trả 200 ngay, rồi chạy bot trong `after()`. Bot là một vòng gọi Claude (Messages API, tự viết vòng lặp, tối đa 4 lần gọi) với công cụ tra sản phẩm từ chính cơ sở dữ liệu của web. Mọi lời gọi ra Zernio đi qua một lớp `SocialApi` duy nhất, để sau này thay bằng app Meta riêng mà không sửa bot hay Hộp thư.

**Tech Stack:** Next.js 16.4.6, Payload 3.96.0 (Postgres), TypeScript, zod 4, fuse.js, `@anthropic-ai/sdk` (thêm mới), Zernio API v2, vitest 4 (unit, int), Playwright 1.63 (e2e).

**Spec:** `docs/research-hop-thu-bot.md` (đọc mục E "Thiết kế đề xuất" trước). Kế hoạch này dùng tên mã tiếng Anh cho giá trị lưu trong cơ sở dữ liệu. Bảng đối chiếu với tên trong spec:

| Spec | Mã |
|---|---|
| kênh `messenger`, `binh_luan`, `web` | `Channel` = `'messenger' \| 'comment' \| 'web'` |
| trạng thái `bot`, `cho_nguoi`, `xong` | `ConvStatus` = `'bot' \| 'waiting' \| 'done'` |
| người gửi `khach`, `bot`, `nguoi` + gửi từ `hop_thu`, `app_meta` | `Sender` = `'customer' \| 'bot' \| 'staff_inbox' \| 'staff_app'` |
| lớp nối kênh | `SocialApi` trong `web/src/lib/inbox/social/` |

**Vì sao không dùng Managed Agents:** bot chỉ gọi ba công cụ đọc cơ sở dữ liệu của web, phải trả lời Messenger trong 30 giây, và chạy ngay trong request webhook. Một vòng gọi Messages API do mình viết là đủ, nhanh hơn và không có phí phiên.

## Global Constraints

Mọi task đều phải theo các dòng dưới. Lệnh chạy từ `web/`. Test int cần DB test đang chạy (`docker compose -f docker-compose.test.yml up -d`, cổng 54329).

- Nhánh làm việc: `hop-thu`, tách từ `main`. Mỗi commit kết thúc bằng dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Lời commit bằng tiếng Việt, như lịch sử repo.
- Chữ hiện cho khách và cho nhân viên đều bằng tiếng Việt có dấu.
- `/api` thuộc Payload. Webhook, cron và chat trên web là endpoint gốc của Payload, đăng ký trong `endpoints` của `web/src/payload.config.ts`. Endpoint nhân viên dùng `staffEndpoint` trong `web/src/endpoints/staff/respond.ts` và đăng ký trong `web/src/admin/endpoints.ts`.
- Giờ Việt Nam = UTC+7, không có giờ mùa hè. Bot nghỉ khi giờ Việt Nam từ 0 đến 4 (tức 0:00 đến 4:59). 5:00 bot chạy lại.
- Bố trả lời tay (từ Hộp thư hoặc app Meta Business Suite) thì bot tạm dừng trên hội thoại đó **12 giờ**.
- Cửa sổ trả lời Messenger: **24 giờ** kể từ tin cuối của khách. Từ 24 giờ đến hết **7 ngày** chỉ người trả lời được, và chỉ khi biến môi trường `ZERNIO_HUMAN_AGENT` bằng `1` (gửi kèm `messagingType: 'MESSAGE_TAG'`, `messageTag: 'HUMAN_AGENT'`). Bot không bao giờ dùng tag này.
- Nhắn riêng cho người bình luận: **một lần mỗi bình luận**, trong **7 ngày** kể từ lúc bình luận.
- Tình trạng hàng chỉ dùng ba chữ của `STOCK_LABEL` trong `web/src/lib/domain/stock.ts`: Còn hàng, Hết hàng, Đặt trước. Không bao giờ đưa số lượng tồn cho bot.
- Sản phẩm `contactForPrice` hoặc không có `price` thì giá là chữ `Liên hệ`, không bao giờ là số. Giá có số thì định dạng bằng `formatVnd` trong `web/src/lib/domain/money.ts` (ví dụ `1.250.000₫`).
- Link sản phẩm: `${NEXT_PUBLIC_SITE_URL}/san-pham/${slug}`. Link tìm kiếm: `${NEXT_PUBLIC_SITE_URL}/tim-kiem?q=<từ khóa đã encodeURIComponent>`.
- Claude: model mặc định `claude-opus-5-5`, ghi đè bằng biến `BOT_MODEL`. `output_config: { effort: 'low' }`, `max_tokens: 4000`, không gửi `thinking`. Với `claude-opus-5-5` và `claude-sonnet-5-5`, gọi `client.beta.messages.create` kèm `betas: ['server-side-fallback-2026-07-01']` và `fallbacks: 'default'`. Model khác thì gọi không kèm hai trường đó. Client: `new Anthropic({ timeout: 20_000, maxRetries: 0 })`, khóa đọc từ `ANTHROPIC_API_KEY`.
- Hạn giờ của bot: tối đa **4** lần gọi model cho một câu trả lời. Chỉ bắt đầu một lần gọi mới khi đã trôi qua dưới **15 giây** kể từ lúc bắt đầu. Quá thì chuyển cho người.
- Zernio: gốc `https://api.zernio.com/v2` (ghi đè bằng `ZERNIO_API_BASE`, chỉ để test), header `Authorization: Bearer ${ZERNIO_API_KEY}`, mọi request POST kèm header `Idempotency-Key`. Timeout mỗi request 10 giây.
- Webhook Zernio ký theo Standard Webhooks: header `webhook-id`, `webhook-timestamp` (giây Unix), `webhook-signature` (một hoặc nhiều mục `v1,<base64>` cách nhau bằng dấu cách). Chữ ký là HMAC-SHA256 của chuỗi `${id}.${timestamp}.${rawBody}`, khóa là phần sau `whsec_` đã giải base64. Lệch thời gian quá **300 giây** thì từ chối. Thiếu khóa ký trong cấu hình thì từ chối mọi request (503), không bỏ qua bước kiểm tra.
- Chat trên web: mỗi IP tối đa **10** câu mỗi 10 phút, mỗi phiên tối đa **10** câu mỗi 10 phút (dùng `rateLimited` trong `web/src/endpoints/rateLimit.ts`, kind `chat`), cả web tối đa **300** câu trả lời của bot mỗi ngày Việt Nam. Mỗi câu của khách dài 1 đến 500 ký tự.
- CSS module không có mã màu hex. Màu mới thêm vào `web/src/styles/tokens.css` hoặc `web/src/styles/staff-tokens.css` và vào `PAIRS` của `web/tests/unit/tokens.spec.ts`.
- Không in, không ghi log khóa bí mật: `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `CRON_SECRET`.
- Không đụng tới Zalo cá nhân. Zalo Bot (`sendZaloBot` trong `web/src/lib/notify/zaloBot.ts`) chỉ dùng để báo bố.
- Không gọi Claude thật trong unit, int hay e2e. Mọi test dùng hàm giả.

**Câu chữ cố định** (đặt trong `web/src/lib/inbox/copy.ts`, test so đúng từng chữ):

```ts
export const disclosure = (brand: string) => `Dạ, em là trợ lý tự động của ${brand || 'cửa hàng'}.`
export const HANDOFF_TEXT = 'Dạ, em đã chuyển câu hỏi cho nhân viên cửa hàng. Anh/chị chờ một chút, cửa hàng sẽ trả lời sớm ạ.'
export const WEB_HANDOFF_TEXT = 'Dạ, câu này anh/chị nhắn Zalo cửa hàng giúp em nhé. Em đã chép sẵn câu hỏi, anh/chị chỉ cần dán vào.'
export const WEB_NIGHT_TEXT = 'Trợ lý tự động nghỉ từ 0 giờ đến 5 giờ sáng. Anh/chị nhắn Zalo cửa hàng, sáng mai cửa hàng trả lời ạ.'
export const WEB_LIMIT_TEXT = 'Trợ lý tự động đang quá tải. Anh/chị nhắn Zalo cửa hàng giúp em nhé.'
export const WEB_OFF_TEXT = 'Trợ lý tự động đang tạm tắt. Anh/chị nhắn Zalo cửa hàng giúp em nhé.'
export const WEB_WELCOME = 'Dạ, em là trợ lý tự động của cửa hàng. Anh/chị cần tìm linh kiện gì ạ?'
export const AWAY_MESSAGE = 'Cửa hàng đã nhận tin nhắn. Từ 0 giờ đến 5 giờ sáng cửa hàng nghỉ, sáng mai cửa hàng trả lời anh/chị ạ.'
export const notifyText = (o: { channelLabel: string; name: string | null; text: string; reason: string; url: string }) =>
	`Hộp thư (${o.channelLabel}): ${o.name ?? 'Khách'} cần người trả lời. Lý do: ${o.reason}. Tin: "${o.text.slice(0, 160)}". Mở: ${o.url}`
```

`channelLabel`: `messenger` → `Messenger`, `comment` → `Bình luận`, `web` → `Chat web`. `AWAY_MESSAGE` không dùng trong mã. Chủ dán câu này vào tin vắng mặt của Meta Business Suite (Task 14).

## Review Focus

Năm trường hợp dễ làm khách hoặc bố khó chịu nhất mà spec không nói thẳng. Mỗi dòng có test ở task được ghi trong ngoặc.

1. Khách gửi ba tin liền nhau trong vài giây: bot trả lời một lần cho cả ba, không trả lời ba lần (Task 5, test `runBot trả lời một lần cho tin dồn dập`).
2. Zernio gửi lại cùng một sự kiện, hoặc báo lại tin chính bot vừa gửi (`message.sent` với `sentVia: 'api'`): không lưu trùng, không tạm dừng bot (Task 3, test `ingest bỏ qua sự kiện trùng` và `ingest bỏ qua tin vọng của bot`).
3. Khách chỉ gửi ảnh hay sticker, hoặc sự kiện bị cắt (`dataTruncated`): bot không gọi Claude, gửi `HANDOFF_TEXT` và báo bố (Task 5, test `runBot chuyển người khi tin không có chữ`).
4. Ranh giới giờ nghỉ: 16:59 UTC chạy, 17:00 UTC nghỉ, 21:59 UTC nghỉ, 22:00 UTC chạy (Task 5, test `isQuietHours đúng ranh giới`).
5. Bố trả lời trong app đúng lúc bot đang soạn: bot đọc lại hội thoại trước khi gửi và bỏ câu trả lời nếu hội thoại đã bị tạm dừng (Task 5, test `runBot không gửi khi bố vừa trả lời`).

---

## Task 0: Thử Zernio với fanpage thật (cần chủ)

Task này cần người quản trị fanpage. Các task 1 đến 13 không phải chờ task này: chúng dùng mẫu sự kiện dựng từ đặc tả OpenAPI của Zernio. Task 14 thì phải có kết quả task này.

**Files:**
- Create: `web/scripts/zernio-spike.mjs`
- Create: `docs/zernio-spike.md`
- Create: `web/tests/fixtures/zernio/README.md`
- Modify: `web/.gitignore` (thêm `tests/fixtures/zernio/raw/`)

**Interfaces:**
- Produces: các biến `ZERNIO_API_KEY`, `ZERNIO_ACCOUNT_ID`, `ZERNIO_WEBHOOK_SECRET` trong `web/.env.local`; mẫu sự kiện thật đã xóa tên và số điện thoại trong `web/tests/fixtures/zernio/` (thay các file Task 2 tạo nếu khác).

- [ ] **Step 1: Viết `web/scripts/zernio-spike.mjs`** với các lệnh con, đọc khóa từ `web/.env.local`, không in khóa:
  - `--accounts`: `GET /accounts`, in `id`, `platform`, `displayName`, `status` của từng tài khoản.
  - `--listen <cổng>`: máy chủ HTTP nhỏ, kiểm chữ ký như Global Constraints, ghi từng sự kiện vào `web/tests/fixtures/zernio/raw/<type>-<n>.json`, in `type` và kết quả kiểm chữ ký.
  - `--webhook <url>`: `POST /webhooks` với `name: 'hop-thu-thu'`, `url`, `events: ['message.received', 'message.sent', 'comment.received']`, `accountIds: [ZERNIO_ACCOUNT_ID]`. Ghi `secret` trả về vào dòng `ZERNIO_WEBHOOK_SECRET=` của `web/.env.local` (không in ra màn hình). In `id` của webhook.
  - `--send <conversationId> <chữ>`, `--human-agent <conversationId> <chữ>`, `--reply-comment <commentId> <chữ>`, `--private-reply <commentId> <chữ>`: gọi các API ở Task 2, in mã HTTP và thân trả về.
- [ ] **Step 2: Viết `docs/zernio-spike.md`** theo khuôn `docs/zalo-bot-spike.md`: các bước cho chủ (tạo tài khoản Zernio, nối fanpage, tạo API key, chạy `cloudflared tunnel --url http://localhost:3297`), và bảng kết quả với các dòng sau:
  1. Webhook tin nhắn về không, sau bao lâu.
  2. Webhook bình luận về không.
  3. Gửi tin, trả lời bình luận, nhắn riêng: khách nhận được không, có hiện trong app Meta Business Suite không. Ghi `sentVia` của `message.sent` Zernio báo về sau mỗi lần gửi qua API. Nếu nhắn riêng ra giá trị khác `'api'`, thêm giá trị đó vào nhánh "tin vọng của bot" ở Task 3.
  4. Bố trả lời trong app Meta Business Suite: có `message.sent` không, `sentVia` là gì.
  5. `--human-agent` trên một hội thoại cũ hơn 24 giờ: thành công hay lỗi gì.
  6. `--send` trên một hội thoại cũ hơn 7 ngày: mã HTTP và thân lỗi (để chốt cách nhận ra lỗi ngoài cửa sổ ở Task 2).
- [ ] **Step 3: Chạy cùng chủ, ghi bảng kết quả.** Sao các file trong `raw/` sang `web/tests/fixtures/zernio/` với tên ở Task 2, thay tên thật bằng `Khách Thử`, id thật bằng id giả. `README.md` ghi nguồn và ngày.
- [ ] **Step 4: Nếu kết quả dòng 6 khác cách nhận lỗi ở Task 2,** sửa `classifyError` và test của nó.
- [ ] **Step 5: Commit** (`web/scripts/zernio-spike.mjs`, `docs/zernio-spike.md`, fixtures, `.gitignore`): `Thử Zernio với fanpage thật: script, kết quả và mẫu sự kiện`.

---

## Giai đoạn 1: Messenger và Hộp thư

### Task 1: Dữ liệu hộp thư

**Files:**
- Create: `web/src/lib/inbox/types.ts`
- Create: `web/src/collections/Conversations.ts`
- Create: `web/src/collections/InboxMessages.ts`
- Modify: `web/src/globals/SiteSettings.ts` (thêm `botEnabled`)
- Modify: `web/src/collections/RequestLogs.ts` (thêm lựa chọn `chat` cho `kind`)
- Modify: `web/src/endpoints/rateLimit.ts` (thêm `'chat'` vào `RateKind`)
- Modify: `web/src/payload.config.ts` (đăng ký hai collection)
- Create: migration `web/src/migrations/<thời điểm>_hop_thu.ts` + `.json`, cập nhật `web/src/migrations/index.ts`
- Modify: `web/src/payload-types.ts` (sinh lại)
- Test: `web/tests/int/inboxData.int.spec.ts`

**Interfaces:**
- Produces (`web/src/lib/inbox/types.ts`):
  ```ts
  export type Channel = 'messenger' | 'comment' | 'web'
  export type ConvStatus = 'bot' | 'waiting' | 'done'
  export type Sender = 'customer' | 'bot' | 'staff_inbox' | 'staff_app'
  export const convKey = (channel: Channel, externalId: string) => `${channel}:${externalId}`
  ```
- Produces: collection `conversations` với các trường `key` (text, bắt buộc, duy nhất), `channel` (select `Channel`, bắt buộc, index), `externalId` (text, bắt buộc), `customerId`, `customerName`, `status` (select `ConvStatus`, mặc định `bot`, index), `handoffReason`, `botPausedUntil` (date), `botLockUntil` (date), `lastInboundAt` (date, index), `lastMessageAt` (date, index), `post` (group: `platformPostId`, `content`, `permalink`), `privateReplySent` (checkbox), `ipHash` (text).
- Produces: collection `inbox-messages` với `conversation` (relationship tới `conversations`, bắt buộc, index), `sender` (select `Sender`, bắt buộc), `text` (textarea), `hasAttachment` (checkbox), `externalId` (text, duy nhất, được để trống), `authorId` (text), `replyToExternalId` (text), `staffUser` (relationship tới `users`), `error` (text), `sentAt` (date, bắt buộc, index).
- Produces: `SiteSettings.botEnabled` (checkbox, mặc định `true`, nhãn "Bot tự trả lời", chỉ nhân viên đọc như `notifyEmail`).

Cả hai collection: nhãn tiếng Việt ("Hội thoại", "Tin hộp thư"), `admin.hidden: true`, `access.read: loggedIn`, `create`, `update`, `delete` trả `false`. Mã server ghi bằng `overrideAccess: true`.

- [ ] **Step 1: Viết test int `inboxData.int.spec.ts`** với ba test:
  - `key hội thoại là duy nhất`: tạo hai hội thoại cùng `key` bằng `overrideAccess: true`, lần thứ hai phải ném lỗi.
  - `externalId tin là duy nhất nhưng được để trống`: hai tin cùng `externalId` thì lần thứ hai ném lỗi; hai tin không có `externalId` thì cả hai lưu được.
  - `nhân viên không ghi trực tiếp được`: `payload.create({ collection: 'conversations', overrideAccess: false, user })` ném lỗi `Forbidden`.
- [ ] **Step 2: Chạy** `pnpm exec vitest run --project int tests/int/inboxData.int.spec.ts`. Kết quả mong đợi: FAIL vì chưa có collection.
- [ ] **Step 3: Viết hai collection, sửa SiteSettings, RequestLogs, `RateKind`, đăng ký trong `payload.config.ts`.**
- [ ] **Step 4: Chạy lại test int.** Mong đợi: PASS.
- [ ] **Step 5: Sinh migration và kiểu:** `pnpm payload migrate:create hop_thu`, rồi `pnpm generate:types`, rồi `pnpm check:migrations`. Mong đợi: `check:migrations` báo đạt.
- [ ] **Step 6: Commit:** `Hộp thư: collection hội thoại, tin, công tắc bot và kind chat`.

### Task 2: Lớp nối Zernio

**Files:**
- Create: `web/src/lib/inbox/social/types.ts`
- Create: `web/src/lib/inbox/social/zernio.ts`
- Create: `web/src/lib/inbox/social/index.ts`
- Create: `web/tests/fixtures/zernio/message-received.json`, `message-received-image.json`, `message-sent-api.json`, `message-sent-app.json`, `comment-received.json`, `comment-owner.json`
- Test: `web/tests/unit/inboxZernio.spec.ts`

**Interfaces:**
- Produces (`social/types.ts`):
  ```ts
  export type InboxEvent =
  	| { type: 'message_in'; eventId: string; accountId: string; conversationExternalId: string; customerId: string | null; customerName: string | null; messageExternalId: string; text: string | null; hasAttachment: boolean; at: Date }
  	| { type: 'message_out'; eventId: string; accountId: string; conversationExternalId: string; customerId: string | null; messageExternalId: string; text: string | null; sentVia: string | null; at: Date }
  	| { type: 'comment'; eventId: string; accountId: string; commentId: string; rootCommentId: string; post: { platformPostId: string; content: string | null; permalink: string | null }; authorId: string; authorName: string | null; isOwner: boolean; text: string; at: Date }
  export type SocialErrorKind = 'not_configured' | 'outside_window' | 'quota' | 'temporary' | 'private_reply_used' | 'other'
  export class SocialApiError extends Error { constructor(readonly kind: SocialErrorKind, readonly status: number | null, readonly code: string | null, message: string) }
  export type SocialApi = {
  	sendMessage(i: { conversationExternalId: string; text: string; idempotencyKey: string; humanAgent?: boolean }): Promise<{ messageExternalId: string }>
  	replyToComment(i: { commentId: string; text: string; idempotencyKey: string }): Promise<{ commentId: string }>
  	privateReply(i: { commentId: string; text: string; idempotencyKey: string }): Promise<{ messageExternalId: string }>
  }
  ```
- Produces (`social/zernio.ts`):
  ```ts
  export function verifyZernioSignature(i: { id: string | null; timestamp: string | null; signature: string | null; rawBody: string; secret: string; now: Date }): boolean
  export function parseZernioEvent(body: unknown): InboxEvent | null
  export function classifyError(status: number | null, bodyText: string, op: 'send' | 'reply' | 'private'): SocialErrorKind
  export function createZernioApi(o: { apiKey: string; baseUrl?: string; fetchFn?: typeof fetch }): SocialApi
  ```
- Produces (`social/index.ts`): `getSocialApi(): SocialApi` (đọc `ZERNIO_API_KEY`, `ZERNIO_API_BASE`; thiếu khóa thì mọi hàm ném `SocialApiError('not_configured', ...)`), `humanAgentEnabled(): boolean` (`process.env.ZERNIO_HUMAN_AGENT === '1'`).

Cách đọc payload v2 (đặc tả OpenAPI `https://zernio.com/openapi-v2.json`, mục `webhooks`):
- Vỏ: `id`, `type`, `apiVersion: 2`, `createdAt`, `data`, có thể có `dataTruncated: true` và `test: true`.
- `message.received` và `message.sent`: `data.conversation.id` là `conversationExternalId`, `data.conversation.participantId` là `customerId`. `data.object` có `id` (id tin trên Facebook, là `messageExternalId`), `accountId`, `platform`, `message` (chữ, có thể `null`), `senderName`, `attachments[]`, `sentVia` (`'human' | 'api' | 'broadcast' | 'sequence' | 'workflow' | 'comment_automation' | 'bulk-api' | null`), `createdAt`.
- `comment.received`: `data.object.id` có dạng `{accountId}:{platformPostId}:{platformCommentId}` (là `commentId`, `accountId` là phần trước dấu `:` đầu tiên), `data.object.parentId` (id cùng dạng, hoặc `null` với bình luận gốc), `message`, `createdTime`, `from` (`id`, `name`, `isOwner`), `platform`. `data.post` có `platformPostId`, `content`, `permalink`.
- `rootCommentId` = `parentId ?? id`.
- Bỏ qua (trả `null`): `type` khác ba loại trên, `platform` khác `facebook`, `test: true`.
- `dataTruncated: true` với `message.received`: trả `message_in` với `text: null`, `hasAttachment: false`, `customerName: null`.

`classifyError`: lỗi mạng hoặc hết giờ (`status` là `null`), 408, 429, 5xx → `temporary`. 403 có `error.code` là `message_allowance_exceeded` → `quota`. `op` là `private` và 400 → `private_reply_used`. 4xx mà thân lỗi chứa `2018278` hoặc khớp `/outside[^"]{0,40}window/i` → `outside_window`. Còn lại → `other`. Task 0 dòng 6 có thể đổi quy tắc ngoài cửa sổ.

Gọi API:
- `sendMessage`: `POST /messages`, thân `{ conversationId, message }`, thêm `messagingType: 'MESSAGE_TAG', messageTag: 'HUMAN_AGENT'` khi `humanAgent`. Lấy `messageId` trong phản hồi 200.
- `replyToComment`: `POST /comments/${encodeURIComponent(commentId)}/replies`, thân `{ text }`. Lấy `id` trong phản hồi 201.
- `privateReply`: `POST /comments/${encodeURIComponent(commentId)}/private-replies`, thân `{ text }`. Lấy `messageId` trong phản hồi 201.

- [ ] **Step 1: Tạo sáu file mẫu** theo các trường ở trên. `message-received-image.json` có `message: null` và một phần tử `attachments` kiểu `image`. `message-sent-api.json` có `sentVia: 'api'`, `message-sent-app.json` có `sentVia: null`. `comment-owner.json` có `from.isOwner: true` và `parentId` khác `null`.
- [ ] **Step 2: Viết test unit `inboxZernio.spec.ts`:**
  - `verifyZernioSignature nhận chữ ký đúng`: test tự ký bằng `createHmac('sha256', Buffer.from(base64, 'base64'))` trên `${id}.${ts}.${raw}`, khóa `whsec_` + base64. Mong đợi `true`.
  - `verifyZernioSignature từ chối thân bị sửa, sai khóa, lệch 301 giây, thiếu header`: mỗi trường hợp `false`. Header có hai chữ ký (`v1,sai v1,đúng`) thì `true`.
  - `parseZernioEvent đọc tin đến`: từ `message-received.json` ra `type: 'message_in'`, đúng `conversationExternalId`, `messageExternalId`, `text`, `customerName`.
  - `parseZernioEvent đọc tin chỉ có ảnh và tin bị cắt`: `text: null`; ảnh thì `hasAttachment: true`.
  - `parseZernioEvent đọc tin đi và sentVia`: `'api'` và `null` giữ nguyên.
  - `parseZernioEvent đọc bình luận`: `accountId` lấy từ đầu `id`, `rootCommentId` bằng `parentId` khi có, `isOwner` đúng.
  - `parseZernioEvent bỏ qua instagram, loại khác và test`: trả `null`.
  - `classifyError`: bảng các trường hợp ở trên ra đúng loại.
  - `createZernioApi gửi đúng request`: `fetchFn` giả ghi lại URL, method, header `Authorization`, `Idempotency-Key`, thân; `sendMessage` với `humanAgent: true` có `messagingType` và `messageTag`; `replyToComment` mã hóa `:` trong đường dẫn thành `%3A`.
  - `createZernioApi ném SocialApiError đúng loại`: `fetchFn` trả 403 `{ "error": { "code": "message_allowance_exceeded" } }` thì `kind` là `quota`.
- [ ] **Step 3: Chạy** `pnpm exec vitest run --project unit tests/unit/inboxZernio.spec.ts`. Mong đợi: FAIL.
- [ ] **Step 4: Viết ba file trong `social/`.** Kiểm chữ ký bằng `timingSafeEqual` trên hai buffer cùng độ dài.
- [ ] **Step 5: Chạy lại.** Mong đợi: PASS.
- [ ] **Step 6: Commit:** `Hộp thư: lớp nối Zernio (chữ ký, đọc sự kiện, gửi tin, phân loại lỗi)`.

### Task 3: Ghi sự kiện tin nhắn vào hộp thư

**Files:**
- Create: `web/src/lib/inbox/store.ts`
- Create: `web/src/lib/inbox/ingest.ts`
- Test: `web/tests/int/inboxIngest.int.spec.ts`

**Interfaces:**
- Consumes: `InboxEvent` (Task 2), `convKey`, `Channel`, `Sender` (Task 1).
- Produces (`store.ts`):
  ```ts
  export async function findOrCreateConversation(payload: Payload, i: { channel: Channel; externalId: string; customerId?: string | null; customerName?: string | null; post?: { platformPostId: string; content: string | null; permalink: string | null } }): Promise<Conversation>
  export async function addMessage(payload: Payload, i: { conversation: number; sender: Sender; text: string | null; sentAt: Date; externalId?: string | null; hasAttachment?: boolean; authorId?: string | null; replyToExternalId?: string | null; staffUser?: number | null; error?: string | null }): Promise<InboxMessage | 'duplicate'>
  export async function recentMessages(payload: Payload, conversation: number, limit: number): Promise<InboxMessage[]> // cũ trước, mới sau
  export async function claimBotLock(payload: Payload, conversation: number, now: Date, seconds: number): Promise<boolean>
  export async function releaseBotLock(payload: Payload, conversation: number): Promise<void>
  ```
- Produces (`ingest.ts`):
  ```ts
  export type IngestResult = { conversationId: number; runBot: boolean } | { skipped: 'duplicate' | 'own_echo' | 'ignored' }
  export async function ingestEvent(payload: Payload, ev: InboxEvent, now: Date): Promise<IngestResult>
  ```

Quy tắc:
- `findOrCreateConversation`: tìm theo `key`. Không có thì tạo với `status: 'bot'`. Tạo bị lỗi thì tìm lại một lần theo `key`, vẫn không có thì ném lỗi tiếp.
- `addMessage`: có `externalId` mà đã có tin cùng `externalId` thì trả `'duplicate'`. Tạo bị lỗi thì tìm lại theo `externalId`, có thì `'duplicate'`, không có thì ném lỗi tiếp. Sau khi lưu, cập nhật `lastMessageAt` của hội thoại. Tin `customer` thì cập nhật thêm `lastInboundAt`.
- `claimBotLock`: một câu SQL qua `dbOf({ payload })` (`web/src/lib/inventory/ledger.ts`): `UPDATE conversations SET bot_lock_until = $until WHERE id = $id AND (bot_lock_until IS NULL OR bot_lock_until < $now) RETURNING id`. Có dòng trả về thì `true`.
- `ingestEvent`:
  - `message_in`: hội thoại `messenger`, lưu tin `customer` (cập nhật `customerName` khi có). Hội thoại đang `done` thì chuyển về `bot`. Trả `runBot: true`.
  - `message_out` với `sentVia` là `'api'`: trả `{ skipped: 'own_echo' }`, không lưu gì. Tin của bot và của Hộp thư được lưu lúc gửi (Task 5, Task 7).
  - `message_out` còn lại (`null`, `'human'`, loại khác): lưu tin `staff_app`, đặt `botPausedUntil = now + 12 giờ`, `status: 'bot'`. Trả `runBot: false`.
  - `comment`: trả `{ skipped: 'ignored' }` (Task 10 làm phần này).

- [ ] **Step 1: Viết test int `inboxIngest.int.spec.ts`** (mỗi test dùng id ngẫu nhiên cho `conversationExternalId`):
  - `ingest tin đến tạo hội thoại và tin khách`: hội thoại `channel: 'messenger'`, `status: 'bot'`, `customerName` đúng, `lastInboundAt` bằng `ev.at`. Kết quả `runBot: true`.
  - `ingest bỏ qua sự kiện trùng`: cùng một `message_in` hai lần, lần hai `{ skipped: 'duplicate' }`, chỉ có một tin.
  - `ingest bỏ qua tin vọng của bot`: `message_out` với `sentVia: 'api'` ra `own_echo`, số tin không đổi, `botPausedUntil` vẫn trống.
  - `ingest tin bố gửi từ app tạm dừng bot 12 giờ`: `message_out` với `sentVia: null` lưu tin `staff_app`, `botPausedUntil` bằng `now + 12h` (so tới mili giây).
  - `tin mới mở lại hội thoại đã xong`: đặt `status: 'done'`, ingest `message_in` mới, `status` thành `bot`.
  - `claimBotLock chỉ cho một người giữ`: hai lần gọi liền nhau, lần đầu `true`, lần hai `false`. Sau `releaseBotLock` thì lại `true`.
- [ ] **Step 2: Chạy** `pnpm exec vitest run --project int tests/int/inboxIngest.int.spec.ts`. Mong đợi: FAIL.
- [ ] **Step 3: Viết `store.ts` và `ingest.ts`.**
- [ ] **Step 4: Chạy lại.** Mong đợi: PASS.
- [ ] **Step 5: Commit:** `Hộp thư: ghi tin đến, tin bố gửi từ app, chống trùng và khóa bot`.

### Task 4: Lõi bot (tra sản phẩm, lời nhắc, vòng gọi Claude)

**Files:**
- Modify: `web/package.json` (`pnpm add @anthropic-ai/sdk`)
- Create: `web/src/lib/inbox/copy.ts` (câu chữ ở Global Constraints)
- Create: `web/src/lib/inbox/bot/products.ts`
- Create: `web/src/lib/inbox/bot/shop.ts`
- Create: `web/src/lib/inbox/bot/prompt.ts`
- Create: `web/src/lib/inbox/bot/tools.ts`
- Create: `web/src/lib/inbox/bot/reply.ts`
- Create: `web/src/lib/inbox/bot/client.ts`
- Test: `web/tests/unit/inboxReply.spec.ts`, `web/tests/int/inboxProducts.int.spec.ts`

**Interfaces:**
- Produces (`products.ts`):
  ```ts
  export type BotProduct = { name: string; sku: string; priceText: string; stock: 'Còn hàng' | 'Hết hàng' | 'Đặt trước'; url: string }
  export async function searchProductsForBot(payload: Payload, query: string, limit?: number): Promise<BotProduct[]> // mặc định 5
  ```
  Chỉ mục fuse.js trên sản phẩm đã đăng (`payload.find` với `overrideAccess: false`, giữ lọc hàng mẫu của `publishedRead`), cùng tùy chọn với `makeIndex` và cách tách từ của `find` trong `web/src/components/staff/shell/commandPalette/localSearch.ts`, bỏ dấu bằng `stripVietnamese` (`web/src/lib/domain/text.ts`). Hai trường: `name` (nặng 2), `sku` + tên hãng (nặng 1). Giữ chỉ mục trong bộ nhớ 60 giây. Tình trạng tính bằng `getStockStatus` và `STOCK_LABEL`.
- Produces (`shop.ts`): `export type ShopInfo = { brandName: string; address: string; hotline: string; openingHours: string; siteUrl: string; zaloGreeting: string }` và `export async function loadShopInfo(payload: Payload): Promise<ShopInfo>` (đọc `site-settings` với `overrideAccess: true`, `siteUrl` từ `NEXT_PUBLIC_SITE_URL`, bỏ `/` cuối).
- Produces (`reply.ts`):
  ```ts
  export type BotTurn = { role: 'customer' | 'shop'; text: string }
  export type BotDecision =
  	| { kind: 'reply'; text: string }
  	| { kind: 'handoff'; reason: string }
  	| { kind: 'private_reply'; publicText: string; privateText: string }
  	| { kind: 'skip' }
  export type CreateMessage = (params: BetaCreateParams) => Promise<Anthropic.Beta.BetaMessage>
  export type ReplyDeps = { createMessage: CreateMessage; searchProducts: (q: string) => Promise<BotProduct[]>; model: string; nowMs?: () => number }
  export async function generateReply(i: { channel: Channel; turns: BotTurn[]; shop: ShopInfo; post?: { content: string | null } }, deps: ReplyDeps): Promise<BotDecision>
  ```
  `BetaCreateParams` là kiểu tham số không-stream của `client.beta.messages.create` trong SDK. Lấy đúng tên kiểu theo lỗi của `pnpm exec tsc --noEmit`.
- Produces (`client.ts`): `export function botModel(): string` (`process.env.BOT_MODEL || 'claude-opus-5-5'`), `export function createMessageFn(): CreateMessage`, `export function requestExtras(model: string): object` (trả `{ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }` cho `claude-opus-5-5` và `claude-sonnet-5-5`, còn lại `{}`).
- Produces (`tools.ts`): `export function toolsFor(channel: Channel): Anthropic.Beta.BetaTool[]`. Mọi công cụ có `strict: true` và `additionalProperties: false`:
  - `search_products` `{ query: string }`: mọi kênh.
  - `shop_info` `{}`: mọi kênh.
  - `hand_off` `{ reason: string }`: mọi kênh.
  - `private_reply` `{ public_text: string; private_text: string }` và `skip` `{}`: chỉ kênh `comment`.

Lời nhắc hệ thống (`buildSystemPrompt(channel, shop, post)` trong `prompt.ts`) phải chứa đủ các luật sau, viết bằng tiếng Việt:
- Xưng "em", gọi khách "anh/chị". Trả lời ngắn, tối đa 3 câu. Không dùng markdown, không dùng dấu `*`.
- Giá và tình trạng chỉ lấy từ `search_products`, luôn kèm link sản phẩm công cụ trả về. `priceText` là `Liên hệ` thì nói "liên hệ cửa hàng để báo giá", không đoán số.
- Không nói số lượng tồn. Không hứa giảm giá, không xác nhận đơn, không hứa ngày giao.
- Không tìm thấy sản phẩm thì gửi link tìm kiếm của web với từ khóa của khách.
- Gọi `hand_off` khi: khách hỏi bảo hành, đổi trả, giá sỉ, lắp máy theo ngân sách, muốn đặt mua hay gặp người, hoặc câu không trả lời được bằng công cụ.
- Địa chỉ, hotline, giờ mở cửa lấy từ `shop_info`.
- Kênh `comment`: trả lời công khai ngắn kèm link. Cần tư vấn riêng thì gọi `private_reply`. Chê, khiếu nại, tranh cãi thì gọi `hand_off`. Chỉ gắn tên bạn bè, chỉ biểu tượng cảm xúc, quảng cáo rác thì gọi `skip`. Có `post.content` thì đưa vào làm ngữ cảnh.

Vòng gọi trong `generateReply`:
1. Đổi `turns` thành `messages`: `customer` → `user`, `shop` → `assistant`. Bỏ các lượt `shop` ở đầu. Chỉ giữ 20 lượt cuối.
2. Mỗi lần gọi: `createMessage({ model, max_tokens: 4000, system, messages, tools, output_config: { effort: 'low' }, ...requestExtras(model) })`. Trước mỗi lần gọi, nếu đã trôi qua từ 15 giây trở lên thì trả `{ kind: 'handoff', reason: 'het_gio' }`.
3. `stop_reason`:
   - `tool_use`: có `hand_off`, `private_reply` hay `skip` thì trả quyết định tương ứng ngay. Còn lại thì chạy `search_products` hoặc `shop_info`, đẩy `response.content` nguyên vẹn làm lượt `assistant`, đẩy mọi `tool_result` trong một lượt `user`, rồi gọi tiếp.
   - `end_turn`: nối các khối `text`, bỏ dấu `*`, cắt còn 1000 ký tự. Rỗng thì `handoff` lý do `khong_co_cau_tra_loi`, có chữ thì `reply`.
   - `refusal` → `handoff` lý do `tu_choi`. `max_tokens` → `qua_dai`. Loại khác → `khac`.
4. Gọi quá 4 lần → `handoff` lý do `qua_nhieu_buoc`.
5. `createMessage` ném lỗi thì để lỗi đi tiếp (Task 5 xử lý).

- [ ] **Step 1: `pnpm add @anthropic-ai/sdk`.**
- [ ] **Step 2: Viết test unit `inboxReply.spec.ts`** với `createMessage` giả trả các tin dựng sẵn:
  - `trả lời thẳng khi model kết thúc lượt`: một lần gọi, `end_turn`, chữ `"Dạ **có** ạ"` ra `{ kind: 'reply', text: 'Dạ có ạ' }`.
  - `chạy công cụ tra sản phẩm rồi trả lời`: lần gọi 1 trả `tool_use` `search_products { query: 'ram 8gb' }`, `searchProducts` giả được gọi với `'ram 8gb'`, lần gọi 2 nhận một `tool_result` có `tool_use_id` đúng, rồi `end_turn`.
  - `hand_off kết thúc ngay`: trả `{ kind: 'handoff', reason: 'bảo hành' }`, chỉ một lần gọi.
  - `private_reply và skip chỉ có ở kênh bình luận`: `toolsFor('messenger')` không có hai công cụ này, `toolsFor('comment')` có.
  - `hết giờ thì chuyển người`: `nowMs` giả nhảy 15 000 ms sau lần gọi đầu ra `het_gio`.
  - `refusal thì chuyển người`: ra `tu_choi`.
  - `quá 4 lần gọi thì chuyển người`: model luôn trả `search_products`, ra `qua_nhieu_buoc`, đúng 4 lần gọi.
  - `bỏ lượt cửa hàng ở đầu`: `turns` mở đầu bằng `shop`, `messages[0].role` là `user`.
  - `requestExtras`: `claude-opus-5-5` có `fallbacks: 'default'`, `claude-haiku-5-5` ra `{}`.
- [ ] **Step 3: Viết test int `inboxProducts.int.spec.ts`:** tạo hai sản phẩm đã đăng bằng `newProduct` (`web/tests/helpers/inventory.ts`): một "Chuột Logitech G102" giá 450000, một "RAM Kingston 8GB" có `contactForPrice: true`.
  - `tìm không dấu`: `searchProductsForBot(payload, 'chuot logitech')` có sản phẩm đầu với `priceText: '450.000₫'` và `url` kết thúc bằng `/san-pham/<slug>`.
  - `liên hệ báo giá không lộ giá`: tìm `ram kingston` ra `priceText: 'Liên hệ'`.
  - `không trả số tồn`: đối tượng trả về chỉ có năm khóa `name`, `sku`, `priceText`, `stock`, `url`.
- [ ] **Step 4: Chạy hai test.** Mong đợi: FAIL.
- [ ] **Step 5: Viết `copy.ts` và các file trong `bot/`.**
- [ ] **Step 6: Chạy lại hai test và `pnpm exec tsc --noEmit`.** Mong đợi: PASS, tsc không lỗi.
- [ ] **Step 7: Commit:** `Hộp thư: lõi bot (tra sản phẩm không dấu, lời nhắc, vòng gọi Claude)`.

### Task 5: Chạy bot cho một hội thoại

**Files:**
- Create: `web/src/lib/inbox/time.ts`
- Create: `web/src/lib/inbox/bot/run.ts`
- Test: `web/tests/unit/inboxTime.spec.ts`, `web/tests/int/inboxRun.int.spec.ts`

**Interfaces:**
- Consumes: `store.ts` (Task 3), `generateReply`, `loadShopInfo`, `searchProductsForBot`, `createMessageFn`, `botModel` (Task 4), `getSocialApi`, `SocialApiError` (Task 2), `sendZaloBot`, `copy.ts`.
- Produces (`time.ts`):
  ```ts
  export const PAUSE_MS = 12 * 3600_000
  export const MESSENGER_WINDOW_MS = 24 * 3600_000
  export const HUMAN_AGENT_WINDOW_MS = 7 * 24 * 3600_000
  export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * 3600_000
  export function vnHour(now: Date): number
  export function isQuietHours(now: Date): boolean // vnHour 0..4
  export function vnDayStart(now: Date): Date // 0:00 giờ Việt Nam của ngày đó, theo UTC
  ```
- Produces (`run.ts`):
  ```ts
  export type RunOutcome = 'replied' | 'handed_off' | 'skipped' | 'paused' | 'quiet' | 'disabled' | 'nothing_new' | 'busy' | 'failed'
  export type RunDeps = { social: SocialApi; reply: (i: Parameters<typeof generateReply>[0]) => Promise<BotDecision>; notify: (text: string) => Promise<{ ok: boolean }>; now: () => Date }
  export function defaultRunDeps(payload: Payload): RunDeps
  export async function runBot(payload: Payload, conversationId: number, deps: RunDeps): Promise<RunOutcome>
  ```

Các bước của `runBot` (kênh `messenger`; nhánh `comment` thêm ở Task 10, kênh `web` không đi qua hàm này):
1. `botEnabled` của `site-settings` là `false` → `disabled`.
2. Hội thoại không ở `bot`, hoặc `botPausedUntil > now` → `paused`.
3. `isQuietHours(now)` → `quiet`.
4. `claimBotLock(..., 60)` thất bại → `busy`.
5. Đọc 30 tin gần nhất. Tin cuối không phải `customer`, hoặc `lastInboundAt` cũ hơn 24 giờ → `nothing_new`.
6. Tin cuối không có chữ → quyết định `{ kind: 'handoff', reason: 'khong_co_chu' }`, không gọi `reply`. Còn lại thì gọi `deps.reply` với các tin đổi thành `BotTurn` (`customer` → `customer`, các loại khác → `shop`).
7. Đọc lại hội thoại. Hội thoại đã bị tạm dừng hoặc đã rời `bot` trong lúc soạn → nhả khóa, trả `paused`, không gửi gì.
8. Làm theo quyết định:
   - `reply`: chưa có tin `bot` nào trong 24 giờ qua thì thêm `disclosure(brandName)` và một dòng mới ở đầu. Gửi bằng `sendMessage` với `idempotencyKey: bot:<id tin khách cuối>`. Lưu tin `bot` với `externalId` trả về → `replied`.
   - `handoff`: gửi `HANDOFF_TEXT` (thêm câu giới thiệu như trên), lưu tin `bot`, đặt `status: 'waiting'` và `handoffReason`, gửi `notifyText` qua `deps.notify` với `url` `${siteUrl}/admin/hop-thu?id=<id>` → `handed_off`.
9. `SocialApiError` khi gửi: `temporary` → lưu tin `bot` với `error`, không đổi trạng thái → `failed`. Loại khác → đặt `waiting` với lý do là `kind`, báo bố → `failed`. `deps.reply` ném lỗi → đặt `waiting` lý do `loi_bot`, báo bố → `failed`.
10. Luôn nhả khóa. Nếu có tin `customer` mới hơn tin vừa trả lời thì chạy lại một lần (chỉ một lần).

`runBot` gọi `loadShopInfo(payload)` một lần, dùng `brandName` cho câu giới thiệu, `siteUrl` cho link trong tin báo bố, và đưa `shop` vào tham số của `deps.reply`.

`defaultRunDeps`: `social: getSocialApi()`, `reply: (i) => generateReply(i, { createMessage: createMessageFn(), searchProducts: (q) => searchProductsForBot(payload, q), model: botModel() })`, `notify: sendZaloBot`, `now: () => new Date()`.

- [ ] **Step 1: Viết test unit `inboxTime.spec.ts`:**
  - `isQuietHours đúng ranh giới`: `2026-12-22T16:59:59Z` → `false`, `T17:00:00Z` → `true`, `T21:59:59Z` → `true`, `T22:00:00Z` → `false`.
  - `vnDayStart`: `2026-12-22T18:30:00Z` (1:30 sáng 23/12 giờ Việt Nam) → `2026-12-22T17:00:00Z`.
- [ ] **Step 2: Viết test int `inboxRun.int.spec.ts`** với `social`, `reply`, `notify` giả, `now` cố định lúc `2026-12-22T03:00:00Z` (10 giờ sáng giờ Việt Nam). Mỗi test tạo hội thoại riêng bằng `ingestEvent`. Đặt `botEnabled: true` trong `beforeAll` và trả lại giá trị cũ trong `afterAll`.
  - `runBot trả lời và giới thiệu ở tin đầu`: `reply` giả trả `{ kind: 'reply', text: 'Còn hàng ạ' }`. `sendMessage` nhận `text` bằng `disclosure(brand) + '\n' + 'Còn hàng ạ'` và `idempotencyKey` bắt đầu bằng `bot:`. Có một tin `bot` với `externalId` giả. Kết quả `replied`.
  - `không giới thiệu lại trong 24 giờ`: lần trả lời thứ hai không có câu giới thiệu.
  - `runBot trả lời một lần cho tin dồn dập`: ingest ba tin khách. Gọi `runBot` ba lần cùng lúc bằng `Promise.all`. `sendMessage` được gọi đúng một lần, và `reply` nhận đủ ba lượt khách.
  - `runBot chuyển người khi tin không có chữ`: tin từ `message-received-image.json`. `reply` không được gọi, `sendMessage` nhận `HANDOFF_TEXT` (có câu giới thiệu), `status` là `waiting`, `notify` được gọi một lần với chuỗi chứa `/admin/hop-thu?id=`.
  - `runBot không gửi khi bố vừa trả lời`: `reply` giả, trong lúc chạy, đặt `botPausedUntil` của hội thoại thành `now + 1h`. Kết quả `paused`, `sendMessage` không được gọi.
  - `runBot nghỉ ban đêm`: `now` lúc `2026-12-22T18:00:00Z` → `quiet`, không gọi gì.
  - `runBot tắt khi botEnabled false`: → `disabled`.
  - `lỗi ngoài cửa sổ thì chuyển người`: `sendMessage` ném `SocialApiError('outside_window', ...)` → `failed`, `status: 'waiting'`, `handoffReason: 'outside_window'`, `notify` được gọi.
- [ ] **Step 3: Chạy** cả hai test. Mong đợi: FAIL.
- [ ] **Step 4: Viết `time.ts` và `run.ts`.**
- [ ] **Step 5: Chạy lại.** Mong đợi: PASS.
- [ ] **Step 6: Commit:** `Hộp thư: chạy bot cho hội thoại (giờ nghỉ, khóa, giới thiệu, chuyển người)`.

### Task 6: Endpoint webhook Zernio

**Files:**
- Create: `web/src/endpoints/webhooks/zernio.ts`
- Modify: `web/src/payload.config.ts` (thêm vào `endpoints`)
- Test: `web/tests/int/inboxWebhook.int.spec.ts`

**Interfaces:**
- Consumes: `verifyZernioSignature`, `parseZernioEvent` (Task 2), `ingestEvent` (Task 3), `runBot`, `defaultRunDeps` (Task 5).
- Produces:
  ```ts
  export function createZernioWebhookEndpoint(deps: { runBot: (payload: Payload, conversationId: number) => Promise<unknown>; secret: () => string | undefined; accountId: () => string | undefined; now: () => Date }): Endpoint
  export const zernioWebhookEndpoint: Endpoint // path '/webhooks/zernio', method 'post', deps thật
  ```

Handler:
1. `secret()` rỗng → 503 `{ error: 'not_configured' }` và một dòng `console.error` không có khóa.
2. Đọc thân thô bằng `await req.text!()`. Sai chữ ký → 401 `{ error: 'bad_signature' }`.
3. `JSON.parse` lỗi → 400. `parseZernioEvent` ra `null`, hoặc `accountId()` có giá trị mà khác `ev.accountId` → 200 `{ ok: true, ignored: true }`.
4. `ingestEvent`. Lỗi → 500, để Zernio gửi lại (chống trùng ở Task 3 làm việc gửi lại an toàn).
5. `runBot: true` → `after(() => deps.runBot(req.payload, conversationId).catch(log))`. Trả 200 `{ ok: true }`.

Bản thật dùng `secret: () => process.env.ZERNIO_WEBHOOK_SECRET`, `accountId: () => process.env.ZERNIO_ACCOUNT_ID`, `runBot: (p, id) => runBot(p, id, defaultRunDeps(p))`.

- [ ] **Step 1: Viết test int `inboxWebhook.int.spec.ts`.** Dựng request: `Object.assign(new Request('http://localhost/api/webhooks/zernio', { method: 'POST', headers, body: raw }), { payload, context: {}, routeParams: {} }) as unknown as PayloadRequest`, ký bằng hàm ký dùng chung với test Task 2 (chuyển hàm đó vào `web/tests/helpers/zernioSign.ts`). `after` đã được mock chạy ngay trong `vitest.setup.ts`.
  - `thiếu khóa thì 503`: `secret: () => undefined` → 503.
  - `sai chữ ký thì 401 và không lưu gì`.
  - `tin đến hợp lệ thì lưu và gọi bot`: 200, `runBot` giả được gọi một lần với id hội thoại mới.
  - `gửi lại cùng sự kiện thì 200 và không gọi bot lần hai`.
  - `tài khoản khác thì bỏ qua`: `accountId: () => 'khac'` → 200 `ignored: true`, không lưu.
  - `sự kiện test của Zernio thì bỏ qua`: thân có `test: true` → `ignored: true`.
- [ ] **Step 2: Chạy** `pnpm exec vitest run --project int tests/int/inboxWebhook.int.spec.ts`. Mong đợi: FAIL.
- [ ] **Step 3: Viết endpoint, đăng ký trong `payload.config.ts`.**
- [ ] **Step 4: Chạy lại.** Mong đợi: PASS.
- [ ] **Step 5: Commit:** `Hộp thư: endpoint webhook Zernio`.

### Task 7: API cho trang Hộp thư và huy hiệu

**Files:**
- Create: `web/src/lib/inbox/staffRead.ts`
- Create: `web/src/lib/inbox/staffWrite.ts`
- Create: `web/src/endpoints/staff/inboxList.ts`, `inboxThread.ts`, `inboxReply.ts`, `inboxStatus.ts`
- Modify: `web/src/admin/endpoints.ts`
- Modify: `web/src/lib/staff/todo.ts` (thêm `inboxWaiting`)
- Modify: `web/tests/int/staffTodo.int.spec.ts` (danh sách đường dẫn ở dòng 100–113)
- Test: `web/tests/int/inboxStaff.int.spec.ts`

**Interfaces:**
- Consumes: `store.ts`, `time.ts`, `SocialApi`, `getSocialApi`, `humanAgentEnabled`.
- Produces (`staffRead.ts`):
  ```ts
  export type InboxQuery = { channel: Channel | null; status: ConvStatus | null; page: number }
  export function parseInboxQuery(sp: Record<string, string | string[] | undefined>): InboxQuery // tham số 'kenh', 'trang-thai', 'trang'
  export type InboxRow = { id: number; channel: Channel; customerName: string | null; status: ConvStatus; lastText: string | null; lastSender: Sender | null; lastAt: string }
  export async function loadInboxList(payload: Payload, q: InboxQuery): Promise<{ rows: InboxRow[]; total: number; page: number; pageSize: 30 }>
  export type ReplyMode = { allowed: boolean; humanAgent: boolean; endsAt: string | null }
  export type InboxThread = { id: number; channel: Channel; customerName: string | null; status: ConvStatus; handoffReason: string | null; botPausedUntil: string | null; post: { content: string | null; permalink: string | null } | null; messages: { id: number; sender: Sender; text: string | null; hasAttachment: boolean; sentAt: string; error: string | null }[]; reply: { message: ReplyMode; publicComment: boolean; privateComment: boolean } }
  export async function loadThread(payload: Payload, id: number, now: Date, humanAgent: boolean): Promise<InboxThread | null>
  ```
  Thứ tự danh sách: `waiting` trước, sau đó `lastMessageAt` mới trước. `messages`: 100 tin gần nhất, cũ trước.
  `reply.message` cho `messenger`: tin khách cuối trong 24 giờ → `{ allowed: true, humanAgent: false, endsAt: lastInboundAt + 24h }`. Từ 24 giờ đến 7 ngày và `humanAgent` → `{ allowed: true, humanAgent: true, endsAt: lastInboundAt + 7d }`. Còn lại `{ allowed: false, ... }`. Kênh khác: `allowed: false`. `publicComment` và `privateComment` là `false` cho tới Task 11.
- Produces (`staffWrite.ts`):
  ```ts
  export type StaffReplyInput = { kind: 'message' | 'public' | 'private'; text: string; clientKey: string }
  export type StaffReplyResult = { ok: true } | { ok: false; error: 'not_allowed' | 'outside_window' | 'private_reply_used' | 'quota' | 'temporary' | 'other' }
  export async function staffReply(payload: Payload, id: number, input: StaffReplyInput, userId: number, deps: { social: SocialApi; now: Date; humanAgent: boolean }): Promise<StaffReplyResult>
  export async function setStatus(payload: Payload, id: number, action: 'to_bot' | 'take_over' | 'done', now: Date): Promise<void>
  ```
  `staffReply` kênh `messenger`, `kind: 'message'`: kiểm cửa sổ như `reply.message`, gửi với `idempotencyKey: staff:<id>:<clientKey>`, lưu tin `staff_inbox` với `staffUser`, rồi đặt `status: 'bot'` và `botPausedUntil = now + 12h`. Kết hợp khác → `not_allowed` (Task 11 mở kênh `comment`). `SocialApiError` đổi thành `error` cùng tên, `not_configured` thành `other`.
  `setStatus`: `to_bot` → `status: 'bot'`, xóa `botPausedUntil` và `handoffReason`. `take_over` → `status: 'waiting'`. `done` → `status: 'done'`.
- Produces (endpoint, đều qua `staffEndpoint`):
  - `GET /staff/inbox` → `loadInboxList` (đọc `req.searchParams`).
  - `GET /staff/inbox/:id` → `loadThread` hoặc 404.
  - `POST /staff/inbox/:id/reply`, thân zod `{ kind: 'message' | 'public' | 'private', text: string(1..2000, đã trim), clientKey: uuid }` → 200 `{ ok: true }`, hoặc 409 `{ ok: false, error }` (`not_allowed`, `outside_window`, `private_reply_used`), hoặc 502 với các lỗi còn lại.
  - `POST /staff/inbox/:id/status`, thân `{ action: 'to_bot' | 'take_over' | 'done' }` → 200.
- Produces: `Todo.inboxWaiting: number` (đếm hội thoại `waiting`) trong `loadTodo`.

- [ ] **Step 1: Viết test int `inboxStaff.int.spec.ts`** (gọi `handler` trực tiếp như `staffTodo.int.spec.ts`, `social` giả qua tham số của `staffReply`):
  - `danh sách đưa hội thoại chờ lên đầu`.
  - `lọc theo kênh và trạng thái`.
  - `luồng tin trả cửa sổ 24 giờ`: tin khách 2 giờ trước → `allowed: true`, `humanAgent: false`.
  - `quá 24 giờ chỉ gửi được khi bật Human Agent`: tin khách 30 giờ trước, `humanAgent: false` → `allowed: false`; `humanAgent: true` → `allowed: true`, `humanAgent: true`.
  - `trả lời từ Hộp thư lưu tin và tạm dừng bot 12 giờ`: `social.sendMessage` nhận `idempotencyKey` `staff:<id>:<clientKey>`, có tin `staff_inbox` với `staffUser`, `botPausedUntil` bằng `now + 12h`, `status` là `bot`.
  - `quá cửa sổ thì không gửi`: tin khách 8 ngày trước → `{ ok: false, error: 'outside_window' }`, `sendMessage` không được gọi.
  - `kênh web không trả lời được`: → `not_allowed`.
  - `đổi trạng thái`: `take_over` rồi `to_bot` xóa `handoffReason`.
  - `todo đếm hội thoại chờ`: `loadTodo` tăng 1 sau khi đặt một hội thoại `waiting`.
  - `endpoint trả lời từ chối thân sai`: thiếu `clientKey` → 400.
- [ ] **Step 2: Sửa danh sách đường dẫn trong `staffTodo.int.spec.ts`** để có thêm `/staff/inbox`, `/staff/inbox/:id`, `/staff/inbox/:id/reply`, `/staff/inbox/:id/status`.
- [ ] **Step 3: Chạy** hai test int. Mong đợi: FAIL.
- [ ] **Step 4: Viết hai file lib, bốn endpoint, đăng ký, sửa `todo.ts`.**
- [ ] **Step 5: Chạy lại hai test int và `pnpm exec vitest run --project unit tests/unit/staffGuards.spec.ts`.** Mong đợi: PASS.
- [ ] **Step 6: Commit:** `Hộp thư: API danh sách, luồng tin, trả lời, đổi trạng thái và đếm hội thoại chờ`.

### Task 8: Màn hình Hộp thư trong quản trị

**Files:**
- Create: `web/src/components/staff/views/Inbox.tsx`
- Create: `web/src/components/staff/views/inbox/InboxBody.tsx` (server), `ThreadPanel.tsx`, `ReplyBox.tsx`, `AutoRefresh.tsx` (client), `Inbox.module.css`
- Modify: `web/src/admin/views.ts` (khóa `inbox`, `path: '/hop-thu'`, `meta.title: 'Hộp thư'`)
- Modify: `web/src/components/staff/shell/StaffNav.tsx` (mục trong nhóm "Bán hàng", sau "Đơn hàng": `{ key: 'inbox', label: 'Hộp thư', icon: 'inbox', href: '/hop-thu', badge: 'inboxWaiting' }`)
- Modify: `web/src/components/staff/shell/StaffNav.client.tsx` (icon `inbox` dùng `ChatsCircle` của Phosphor, `BadgeKey` thêm `'inboxWaiting'`, `BADGES.inboxWaiting = { tone: 'warn', count: (t) => t.inboxWaiting, suffix: 'hội thoại chờ' }`)
- Modify: `web/src/app/(payload)/admin/importMap.js` (`pnpm generate:importmap`)
- Modify: `web/tests/unit/staffGuards.spec.ts` (`EXPECTED_VIEWS` thêm `Inbox.tsx`)
- Modify: `web/tests/e2e/admin-shell.spec.ts` (`NAV_ITEMS` thêm `Hộp thư`)
- Modify: `web/scripts/e2e-prepare.ts` (gieo một hội thoại `messenger` đang `waiting`, khách tên `Khách E2E`, tin cuối "Card RTX 4060 còn hàng không ạ?" lúc chuẩn bị chạy)
- Create: `web/tests/e2e/zernioMock.mjs`
- Modify: `web/tests/e2e/serve.mjs` (chạy mock, truyền `ZERNIO_API_BASE` và `ZERNIO_API_KEY=e2e` vào `next start`)
- Test: `web/tests/e2e/inbox.spec.ts`

**Interfaces:**
- Consumes: `loadInboxList`, `parseInboxQuery`, endpoint của Task 7, `StaffView`, `staffCtx`, các thành phần trong `web/src/components/staff/ui/index.ts`.
- Produces (`zernioMock.mjs`): `export function startZernioMock(port: number): Promise<{ close(): Promise<void> }>`. Trả 200 `{ conversationId: 'c', messageId: 'm_e2e_<n>' }` cho `POST /messages`, 201 `{ id: 'r_e2e_<n>', platformCommentId: 'p', platform: 'facebook', isReply: true }` cho `POST /comments/*/replies`, 201 `{ messageId: 'pm_e2e_<n>', platform: 'facebook' }` cho `POST /comments/*/private-replies`. Cổng 3298.

Màn hình:
- `Inbox` theo khuôn `StockList`: `staffCtx`, `StaffView` tiêu đề "Hộp thư", `Suspense` với `Skeleton`.
- `InboxBody` đọc `loadInboxList` theo `parseInboxQuery(ctx.sp)`. Lọc bằng `FilterBar`: kênh (Tất cả, Messenger, Bình luận, Chat web) và trạng thái (Tất cả, Chờ người, Bot đang trả lời, Xong). Danh sách: tên khách, nhãn kênh, `StatusBadge` (`waiting` → `warn` "Chờ người", `bot` → `info` "Bot", `done` → `neutral` "Xong"), dòng tin cuối cắt 80 ký tự, giờ `dmyHm`. Mỗi dòng là link `?id=<id>` giữ các tham số lọc.
- Có `id` thì hiện `ThreadPanel`. Màn rộng từ 900px: danh sách bên trái, luồng tin bên phải. Màn hẹp hơn: chỉ hiện luồng tin, có link "← Hộp thư" về danh sách.
- `ThreadPanel` (client): tải `GET /api/staff/inbox/:id`, tải lại mỗi 10 giây khi tab đang hiện. Tin khách bên trái, tin bot, Hộp thư và app bên phải, mỗi tin có nhãn người gửi ("Khách", "Bot", "Bạn trả lời", "Trả lời từ app Meta"). Tin có `error` hiện `Notice` tone `danger` "Gửi lỗi". Nút "Giao lại cho bot", "Tôi trả lời", "Xong" gọi `POST .../status` rồi tải lại. Có `handoffReason` thì hiện dòng "Bot chuyển vì: ...".
- `ReplyBox` (client): ô nhập, nút "Gửi" (`Button` `primary`, `busy` khi đang gửi). Sinh `clientKey` bằng `crypto.randomUUID()` một lần cho mỗi lần bấm. `reply.message.allowed` là `false` thì ẩn ô nhập và hiện "Đã quá thời gian trả lời trên web. Hãy trả lời trong app Meta Business Suite." Có `endsAt` thì hiện "Còn trả lời được tới <dmyHm>". Lỗi 409 hoặc 502 thì hiện `Notice` với câu theo `error`: `outside_window` → "Đã quá thời gian Meta cho phép trả lời.", `quota` → "Hết lượt gửi miễn phí của Zernio trong tháng.", `temporary` → "Zernio đang lỗi, thử lại sau ít phút.", còn lại → "Gửi không được, thử lại sau."
- `AutoRefresh` (client): gọi `router.refresh()` mỗi 20 giây khi tab đang hiện, để danh sách cập nhật.
- Nút và link có vùng bấm 44px trên màn cảm ứng như các màn quản trị khác.

- [ ] **Step 1: Viết `tests/e2e/inbox.spec.ts`:**
  - `menu có Hộp thư và huy hiệu`: `adminLogin`, mục "Hộp thư" có `nav-badge` với số ≥ 1.
  - `mở hội thoại và trả lời`: vào `/admin/hop-thu`, bấm dòng "Khách E2E", thấy "Card RTX 4060 còn hàng không ạ?", gõ "Dạ còn ạ", bấm "Gửi", thấy "Dạ còn ạ" với nhãn "Bạn trả lời", trạng thái chuyển thành "Bot".
  - `màn hẹp chỉ hiện luồng tin`: viewport 390×844, mở `?id=`, danh sách không hiện, có link "← Hộp thư", không có thanh cuộn ngang.
  - `axe không có lỗi` trên `/admin/hop-thu?id=<id>`, theo cách các e2e quản trị khác gọi `@axe-core/playwright`.
- [ ] **Step 2: Chạy** `pnpm exec playwright test --project=chromium tests/e2e/inbox.spec.ts`. Mong đợi: FAIL.
- [ ] **Step 3: Viết mock, sửa `serve.mjs` và `e2e-prepare.ts`, viết màn hình, đăng ký view, sửa nav, chạy `pnpm generate:importmap`.**
- [ ] **Step 4: Chạy lại e2e trên, `tests/e2e/admin-shell.spec.ts`, và `pnpm exec vitest run --project unit tests/unit/staffGuards.spec.ts tests/unit/tokens.spec.ts`.** Mong đợi: PASS.
- [ ] **Step 5: Commit:** `Hộp thư: màn hình quản trị, menu, huy hiệu và mock Zernio cho e2e`.

### Task 9: Bot trả lời tin ban đêm lúc 5 giờ sáng

**Files:**
- Create: `web/vercel.json`
- Create: `web/src/lib/inbox/morning.ts`
- Create: `web/src/endpoints/cron/inboxMorning.ts`
- Modify: `web/src/payload.config.ts`
- Test: `web/tests/int/inboxMorning.int.spec.ts`

**Interfaces:**
- Consumes: `runBot`, `defaultRunDeps`, `RunOutcome` (Task 5).
- Produces:
  ```ts
  export async function findUnanswered(payload: Payload, now: Date, limit: number): Promise<number[]> // morning.ts
  export function createInboxMorningEndpoint(deps: { runBot: (payload: Payload, id: number) => Promise<RunOutcome>; cronSecret: () => string | undefined; now: () => Date }): Endpoint
  export const inboxMorningEndpoint: Endpoint // path '/cron/inbox-morning', method 'get'
  ```
- `web/vercel.json`: `{ "crons": [{ "path": "/api/cron/inbox-morning", "schedule": "0 22 * * *" }] }` (22:00 UTC là 5:00 giờ Việt Nam).

`findUnanswered`: hội thoại kênh `messenger` hoặc `comment`, `status: 'bot'`, `botPausedUntil` trống hoặc đã qua, `lastInboundAt` trong 24 giờ qua, tin cuối là của `customer`. Mới trước, tối đa `limit`.
Endpoint: thiếu `CRON_SECRET` → 503. Header `Authorization` khác `Bearer ${CRON_SECRET}` → 401. Chạy `runBot` lần lượt cho tối đa 8 hội thoại, trả `{ checked, outcomes }`.

- [ ] **Step 1: Viết test int `inboxMorning.int.spec.ts`:**
  - `tìm tin chưa trả lời`: hội thoại có tin khách lúc 1 giờ sáng giờ Việt Nam có trong kết quả. Hội thoại tin cuối là `bot`, đang `waiting`, hoặc đang tạm dừng thì không có.
  - `sai khóa thì 401`, `thiếu khóa thì 503`.
  - `chạy bot cho từng hội thoại`: `runBot` giả được gọi đúng với các id `findUnanswered` trả về, không quá 8 lần.
- [ ] **Step 2: Chạy.** Mong đợi: FAIL.
- [ ] **Step 3: Viết `vercel.json`, `morning.ts`, endpoint, đăng ký.**
- [ ] **Step 4: Chạy lại.** Mong đợi: PASS.
- [ ] **Step 5: Commit:** `Hộp thư: cron 5 giờ sáng trả lời tin ban đêm`.

---

## Giai đoạn 2: Bình luận

### Task 10: Ghi bình luận và bot trả lời bình luận

**Files:**
- Modify: `web/src/lib/inbox/ingest.ts` (nhánh `comment`)
- Modify: `web/src/lib/inbox/bot/run.ts` (nhánh kênh `comment`)
- Test: `web/tests/int/inboxComments.int.spec.ts`

**Interfaces:**
- Consumes: `InboxEvent` loại `comment` (Task 2), `store.ts` (Task 3), `BotDecision` (Task 4), `runBot` (Task 5).
- Produces: `ingestEvent` với `comment` trả `{ conversationId, runBot }`. Hội thoại kênh `comment`, `externalId = rootCommentId`, lưu `post`, `customerName` là tên người viết bình luận gốc.

Quy tắc ghi:
- Bình luận của khách: lưu tin `customer` với `externalId = commentId`, `authorId`. Hội thoại `done` thì chuyển về `bot`. `runBot: true`.
- `isOwner: true`: trùng `externalId` thì `duplicate`. Không trùng mà có tin `bot` hoặc `staff_inbox` trong cùng hội thoại, cùng chữ, tạo trong 120 giây qua, chưa có `externalId` → gán `externalId` cho tin đó, trả `own_echo`. Còn lại: hội thoại đã có thì lưu tin `staff_app` và tạm dừng bot 12 giờ, chưa có thì `ignored`. Cả ba trường hợp `runBot: false`.

Nhánh `comment` trong `runBot` (thay cho bước 5 và bước 8 của Task 5):
- Không kiểm cửa sổ 24 giờ.
- Đã có tin `bot` với `authorId` bằng `authorId` của tin khách cuối → `skipped`.
- Truyền `post: { content }` vào `reply`.
- `reply`: `replyToComment` vào `externalId` của tin khách cuối, không thêm câu giới thiệu. Lưu tin `bot` với `externalId` trả về, `authorId` và `replyToExternalId` là của tin khách → `replied`.
- `private_reply`: trả lời công khai `publicText` như trên. Rồi nếu `privateReplySent` là `false` và bình luận chưa quá 7 ngày, gửi `privateReply` với `disclosure(brand) + '\n' + privateText`, đặt `privateReplySent: true`, lưu thêm một tin `bot` → `replied`.
- `skip` → đặt `status: 'done'` → `skipped`.
- `handoff`: không trả lời công khai. Đặt `waiting`, báo bố → `handed_off`.
- Tin khách không có chữ: `skip`, không gọi `reply`.

- [ ] **Step 1: Viết test int `inboxComments.int.spec.ts`** (dùng `comment-received.json` và `comment-owner.json` với id ngẫu nhiên):
  - `bình luận khách tạo hội thoại bình luận có bài đăng`.
  - `trả lời của chính trang trùng chữ với tin bot thì là tin vọng`.
  - `trang trả lời từ Facebook thì tạm dừng bot`.
  - `bot trả lời công khai một lần cho mỗi người`: `replyToComment` nhận `commentId` của khách. Lần `runBot` thứ hai cho bình luận mới của cùng người → `skipped`.
  - `nhắn riêng chỉ một lần`: `private_reply` hai lần trên hai bình luận cùng chuỗi, `privateReply` chỉ được gọi lần đầu.
  - `không nhắn riêng bình luận quá 7 ngày`: bình luận 8 ngày trước → chỉ trả lời công khai.
  - `khiếu nại thì không trả lời công khai`: `handoff` → `replyToComment` không được gọi, `status: 'waiting'`, `notify` được gọi.
  - `skip thì đóng hội thoại`.
- [ ] **Step 2: Chạy.** Mong đợi: FAIL.
- [ ] **Step 3: Sửa `ingest.ts` và `run.ts`.**
- [ ] **Step 4: Chạy lại test này và `inboxIngest`, `inboxRun` của giai đoạn 1.** Mong đợi: PASS.
- [ ] **Step 5: Commit:** `Hộp thư: ghi bình luận và bot trả lời bình luận`.

### Task 11: Bình luận trong Hộp thư

**Files:**
- Modify: `web/src/lib/inbox/staffRead.ts` (`reply.publicComment`, `reply.privateComment`)
- Modify: `web/src/lib/inbox/staffWrite.ts` (`kind: 'public' | 'private'` cho kênh `comment`)
- Modify: `web/src/components/staff/views/inbox/ThreadPanel.tsx`, `ReplyBox.tsx`
- Modify: `web/scripts/e2e-prepare.ts` (gieo một hội thoại `comment`, khách `Khách Bình Luận`, bài đăng có `permalink`)
- Test: thêm vào `web/tests/int/inboxStaff.int.spec.ts` và `web/tests/e2e/inbox.spec.ts`

**Interfaces:**
- Consumes: Task 7, Task 10.
- Produces: kênh `comment`: `publicComment` luôn `true`. `privateComment` là `true` khi `privateReplySent` là `false` và bình luận khách cuối chưa quá 7 ngày. `staffReply` `public` → `replyToComment` vào bình luận khách cuối. `private` → `privateReply` vào bình luận khách cuối, đặt `privateReplySent: true`. Sau khi gửi được, như Task 7: lưu tin `staff_inbox`, `status: 'bot'`, tạm dừng 12 giờ.

Màn hình: luồng tin bình luận có khối bài đăng ở trên (nội dung cắt 200 ký tự, link "Mở bài trên Facebook" tới `permalink`, mở thẻ mới). `ReplyBox` có hai nút: "Trả lời công khai" và "Nhắn riêng". Nút "Nhắn riêng" tắt kèm dòng "Đã nhắn riêng hoặc đã quá 7 ngày" khi `privateComment` là `false`.

- [ ] **Step 1: Thêm test int:** `trả lời công khai bình luận`, `nhắn riêng rồi thì không nhắn được nữa` (lần hai → `private_reply_used`), `luồng tin bình luận có bài đăng`.
- [ ] **Step 2: Thêm test e2e** `trả lời công khai một bình luận`: mở "Khách Bình Luận", thấy link "Mở bài trên Facebook", gõ và bấm "Trả lời công khai", thấy tin với nhãn "Bạn trả lời".
- [ ] **Step 3: Chạy.** Mong đợi: FAIL.
- [ ] **Step 4: Sửa lib và màn hình.**
- [ ] **Step 5: Chạy lại int và e2e của Hộp thư.** Mong đợi: PASS.
- [ ] **Step 6: Commit:** `Hộp thư: trả lời công khai và nhắn riêng bình luận`.

---

## Giai đoạn 3: Bot trên web

### Task 12: API chat trên web

**Files:**
- Create: `web/src/lib/inbox/webChat.ts`
- Create: `web/src/endpoints/chat.ts`
- Modify: `web/src/payload.config.ts`
- Test: `web/tests/int/webChat.int.spec.ts`

**Interfaces:**
- Consumes: `store.ts`, `time.ts`, `generateReply`, `loadShopInfo`, `searchProductsForBot`, `copy.ts`, `rateLimited`, `clientIp`.
- Produces:
  ```ts
  export const WEB_DAILY_CAP = 300
  export type WebChatResult =
  	| { kind: 'reply'; text: string }
  	| { kind: 'zalo'; text: string; zaloText: string }
  	| { kind: 'night' | 'limit' | 'off'; text: string }
  export async function handleWebChat(payload: Payload, i: { session: string; text: string; ip: string }, deps: { reply: (x: Parameters<typeof generateReply>[0]) => Promise<BotDecision>; now: Date }): Promise<WebChatResult>
  export function createChatEndpoint(deps: { reply: ...; now: () => Date }): Endpoint
  export const chatEndpoint: Endpoint // path '/chat', method 'post'
  ```

`handleWebChat`:
1. `botEnabled` là `false` → `{ kind: 'off', text: WEB_OFF_TEXT }`.
2. `isQuietHours` → `{ kind: 'night', text: WEB_NIGHT_TEXT }`.
3. Số tin `bot` của kênh `web` từ `vnDayStart(now)` ≥ `WEB_DAILY_CAP` → `{ kind: 'limit', text: WEB_LIMIT_TEXT }`.
4. Hội thoại `web` với `externalId = session`, `ipHash` = 16 ký tự đầu của sha256 hex của `ip + PAYLOAD_SECRET`. Lưu tin `customer`.
5. `reply` với kênh `web`. `reply` → lưu tin `bot`, trả `{ kind: 'reply' }`. `handoff` → đặt `status: 'done'` và `handoffReason` (khách tự chuyển sang Zalo, bố không trả lời chat web trong Hộp thư, nên hội thoại không được tính vào huy hiệu chờ), lưu tin `bot` chữ `WEB_HANDOFF_TEXT`, trả `{ kind: 'zalo', text: WEB_HANDOFF_TEXT, zaloText }` với `zaloText` = `${zaloGreeting}. ${ba câu khách gần nhất nối bằng ' / '}`. Không báo bố qua Zalo Bot, vì khách tự nhắn Zalo. `reply` ném lỗi → giống `handoff`.

Endpoint: thân zod `{ session: z.uuid(), text: z.string().trim().min(1).max(500) }`, sai → 400 với `fieldErrorsOf`. `rateLimited(req, [{ kind: 'chat', key: clientIp(req), max: 10 }, { kind: 'chat', key: `session:${session}`, max: 10 }])` → 429 `{ error: 'rate_limited' }`. Còn lại 200 với `WebChatResult`, `Cache-Control: no-store`.

- [ ] **Step 1: Viết test int `webChat.int.spec.ts`** (`reply` giả, `now` 10 giờ sáng giờ Việt Nam):
  - `trả lời và lưu hai tin`.
  - `chuyển Zalo kèm câu hỏi đã chép`: `zaloText` bắt đầu bằng `zaloGreeting` và chứa câu khách. Hội thoại có `status: 'done'`.
  - `ban đêm thì không gọi bot`: `now` 1 giờ sáng giờ Việt Nam → `night`, `reply` không được gọi.
  - `đủ 300 câu trong ngày thì dừng`: gieo 300 tin `bot` kênh `web` trong ngày → `limit`.
  - `endpoint chặn câu thứ 11 trong 10 phút của cùng phiên` → 429.
  - `endpoint từ chối câu dài 501 ký tự` → 400.
  - `ip không lưu dạng gốc`: `ipHash` dài 16 ký tự và khác chuỗi IP.
- [ ] **Step 2: Chạy.** Mong đợi: FAIL.
- [ ] **Step 3: Viết `webChat.ts` và endpoint, đăng ký.**
- [ ] **Step 4: Chạy lại.** Mong đợi: PASS.
- [ ] **Step 5: Commit:** `Bot trên web: API chat có giới hạn và giờ nghỉ`.

### Task 13: Khung chat trên web

**Files:**
- Create: `web/src/components/store/chat/ChatLauncher.tsx`, `ChatPanel.tsx`, `Chat.module.css`
- Modify: `web/src/app/(frontend)/layout.tsx` (đặt `<ChatLauncher />` cạnh `<Toaster />`, trong các provider)
- Test: `web/tests/e2e/chat.spec.ts`

**Interfaces:**
- Consumes: `POST /api/chat` (Task 12), `useZalo()` trong `web/src/components/store/ZaloButton.tsx`, các câu trong `copy.ts`.

Hành vi:
- `ChatLauncher` ('use client'): một nút tròn góc dưới phải, `aria-label="Mở trợ lý tư vấn"`. Mã của `ChatPanel` chỉ tải khi bấm lần đầu (`React.lazy` với `import('./ChatPanel')`).
- Vị trí: màn từ 900px trở lên: `right: 24px; bottom: 24px`. Màn hẹp: nằm trên `BottomBar` và thanh mua của `BuyBox` (`bottom: calc(72px + 12px + env(safe-area-inset-bottom))`). `z-index` 38, dưới `CompareTray` (39).
- `ChatPanel`: hộp thoại `role="dialog"`, `aria-label="Trợ lý tư vấn"`, Esc hoặc nút "Đóng" thì đóng và trả tiêu điểm về nút mở. Tin đầu là `WEB_WELCOME`. Danh sách tin có `aria-live="polite"`. Ô nhập tối đa 500 ký tự, Enter thì gửi. Phiên lưu trong `localStorage` khóa `qk-chat-session` (`crypto.randomUUID()`).
- Kết quả `zalo`, `night`, `limit`, `off`: hiện chữ trả về và nút "Nhắn Zalo cửa hàng" gọi `useZalo().chat(zaloText ?? defaultText)`. HTTP 429: hiện `WEB_LIMIT_TEXT` và nút Zalo. Lỗi mạng: "Gửi không được, anh/chị thử lại hoặc nhắn Zalo cửa hàng." và nút Zalo.
- Link trong câu trả lời của bot thành thẻ `<a>` bấm được (chỉ link bắt đầu bằng `NEXT_PUBLIC_SITE_URL`, mở cùng thẻ).
- Màu lấy từ token, không có hex.

- [ ] **Step 1: Viết `tests/e2e/chat.spec.ts`,** chặn `/api/chat` bằng `page.route` trả kết quả dựng sẵn (không gọi Claude):
  - `mở khung chat, gửi câu và thấy trả lời`: trả `{ kind: 'reply', text: 'Dạ còn hàng ạ' }`.
  - `chuyển Zalo có nút Nhắn Zalo cửa hàng`.
  - `Esc đóng và trả tiêu điểm về nút mở`.
  - `nút không che thanh dưới`: viewport 390×844, trên `/` và trên trang sản phẩm đầu tiên của `/search-index.json`, hộp bao của nút mở không giao với `BottomBar` và thanh mua.
  - `chưa bấm thì chưa tải khung chat`: trước khi bấm, không có phần tử `role="dialog"` tên "Trợ lý tư vấn" và không có request tới `/api/chat`.
  - `axe không có lỗi` khi khung chat đang mở.
- [ ] **Step 2: Chạy** `pnpm exec playwright test --project=chromium tests/e2e/chat.spec.ts`. Mong đợi: FAIL.
- [ ] **Step 3: Viết ba file, đặt vào layout.**
- [ ] **Step 4: Chạy lại test trên, `pnpm exec vitest run --project unit tests/unit/tokens.spec.ts tests/unit/knownPaths.spec.ts`, và `pnpm test:perf`.** Mong đợi: PASS. LCP trang chủ dưới 2500 ms (cổng perf hay dao động khi chạy nguội, chạy lại một lần trước khi kết luận).
- [ ] **Step 5: Commit:** `Bot trên web: khung chat tải khi bấm, chuyển sang Zalo`.

---

## Task 14: Kiểm tra cuối, chạy thử với câu hỏi thật, tài liệu triển khai

**Files:**
- Create: `web/scripts/bot-eval.ts`
- Modify: `web/.env.example` (thêm `ZERNIO_API_KEY`, `ZERNIO_ACCOUNT_ID`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_API_BASE`, `ZERNIO_HUMAN_AGENT`, `ANTHROPIC_API_KEY`, `BOT_MODEL`, `CRON_SECRET`, giá trị để trống)
- Modify: `docs/deploy.md` (§2 bảng biến môi trường; mục mới "Hộp thư và bot")
- Modify: `docs/spec.md` (§3 thêm Hộp thư và bot; §6 lộ trình)
- Modify: `docs/research-hop-thu-bot.md` (dòng đầu: trỏ tới kế hoạch này và kết quả `docs/zernio-spike.md`)

**Interfaces:**
- Consumes: `generateReply`, `defaultRunDeps`, `searchProductsForBot`, `loadShopInfo`, `botModel`.

- [ ] **Step 1: Viết `web/scripts/bot-eval.ts`** (chạy bằng `pnpm exec tsx scripts/bot-eval.ts <file câu hỏi>`): đọc một file JSON `[{ "kenh": "messenger" | "comment" | "web", "cau": "..." }]` do chủ đưa (đã bỏ tên và số điện thoại; để ngoài git, ví dụ `data/bot-cau-hoi.json`), gọi `generateReply` thật với DB dev, in mỗi câu: quyết định, chữ trả lời, thời gian. Ghi bảng ra `data/bot-eval-<model>-<ngày>.md`. Có tham số `--model` để thử Sonnet 5.5 và Haiku 5.5.
- [ ] **Step 2: Chạy thử với khoảng 30 câu của chủ** (tốn tiền Claude API: hỏi chủ trước khi chạy). Chủ chấm từng câu: đúng giá, đúng tình trạng, chuyển cho người đúng lúc, dưới 30 giây. Chủ chọn model, ghi vào `BOT_MODEL` nếu khác `claude-opus-5-5`.
- [ ] **Step 3: Ghi `docs/deploy.md`:** bảng biến mới. Thứ tự lên production:
  1. `payload migrate` trước khi build.
  2. Đặt biến môi trường trên Vercel.
  3. Tạo webhook Zernio trỏ tới `https://<domain>/api/webhooks/zernio` bằng `node scripts/zernio-spike.mjs --webhook <url>`, rồi chép khóa ký sang Vercel.
  4. Trong Meta Business Suite: bật tin vắng mặt hẹn giờ 0:00 đến 5:00 với câu `AWAY_MESSAGE`, tắt instant reply, đặt cài đặt phản hồi của bot trong Page Settings > Advanced Messaging.
  5. Ghi thêm việc bổ sung chính sách bảo mật: tin của khách đi qua Zernio và Anthropic.
- [ ] **Step 4: Chạy đủ bộ kiểm tra:** `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm verify:code`. Mong đợi: tất cả PASS.
- [ ] **Step 5: Commit:** `Hộp thư và bot: script chạy thử câu hỏi thật, tài liệu triển khai`.
