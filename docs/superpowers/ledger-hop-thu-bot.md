# SDD ledger — plan: P:/ba-hop-thu/docs/superpowers/plans/2026-12-22-hop-thu-bot.md

Spec: P:/ba-hop-thu/docs/research-hop-thu-bot.md
Worktree: P:/ba-hop-thu (branch hop-thu from main 3a8fab8). web/media is a JUNCTION to P:/ba/web/media (remove with `cmd /c rmdir` before deleting the worktree). web/.env.local copied from P:/ba/web.
Plan commit: 5516160.

## Pre-flight scan (2026-12-22)

| Rows | Produces → consumes | Finding |
|---|---|---|
| T1 ↔ T3, T5, T7, T10, T12 | collections `conversations`, `inbox-messages`, `types.ts` (`Channel`, `ConvStatus`, `Sender`, `convKey`) | consistent |
| T1 ↔ T12 | RequestLogs kind `chat`, `RateKind` 'chat' | consistent |
| T2 ↔ T3, T5, T6, T7, T10 | `InboxEvent`, `SocialApi`, `SocialApiError`, `verifyZernioSignature`, `parseZernioEvent`, `getSocialApi`, `humanAgentEnabled` | consistent |
| T2 ↔ T6 | test signing helper: T6 says "move it to tests/helpers/zernioSign.ts" | R1 |
| T3 ↔ T5, T7, T9, T10, T12 | `store.ts` (`findOrCreateConversation`, `addMessage`, `recentMessages`, `claimBotLock`, `releaseBotLock`) | consistent |
| T3 ↔ T10 | ingest `comment` → `ignored` until T10 replaces | consistent |
| T4 ↔ T5, T12, T14 | `generateReply` input `{ channel, turns, shop, post? }`, `BotDecision`, `loadShopInfo`, `searchProductsForBot`, `createMessageFn`, `botModel`, `copy.ts` | consistent (shop loading clarified in plan before commit) |
| T5 ↔ T6, T9, T10 | `runBot`, `defaultRunDeps`, `RunOutcome` | consistent; comment branch only after T10, and no comment conversations exist before T10 |
| T7 ↔ T8, T11 | staff endpoints, `InboxThread.reply`, `Todo.inboxWaiting` | consistent |
| T8 ↔ T11 | `ThreadPanel`, `ReplyBox`, `e2e-prepare.ts` seeding, `zernioMock.mjs` | consistent |
| T12 ↔ T13 | `WebChatResult` shape | consistent |
| T0 ↔ T14 | spike results needed for go-live docs | R0 |
| T1 self | test + migration + generate:types | consistent |
| T2 self | classifyError order as listed | consistent |
| T3 self | consistent |
| T4 self | `BetaCreateParams` name resolved by tsc | consistent |
| T5 self | burst test: 3 concurrent runBot, lock → one send | consistent |
| T6 self | `after` mocked in vitest.setup.ts | consistent |
| T7 self | consistent |
| T8 self | consistent |
| T9 self | shared DB: assert own ids only | R2 |
| T10 self | consistent |
| T11 self | consistent |
| T12 self | daily cap counted per VN day on a shared, persistent test DB | R2 |
| T13 self | consistent |
| T14 self | step 2 runs real Claude (costs money) and needs the owner's questions | R0 |
| Global | `botEnabled` default true; existing global row | R3 |

## Rulings

- Ruling R0: Task 0 (Zernio spike) and Task 14 step 2 (real-question eval) need the fanpage admin / owner and real money; run Tasks 1–13 and Task 14 steps 1, 3, 4, 5 now, park T0 and T14 step 2 for the owner — the plan says T1–T13 do not wait on T0 — if wrong, fixtures built from the OpenAPI spec may differ from live payloads; T0 step 4 exists to fix that.
- Ruling R1: Task 2 creates `web/tests/helpers/zernioSign.ts` (sign helper) from the start and its unit test uses it; Task 6 reuses it — avoids a move — none.
- Ruling R2: int tests run on a shared, persistent test DB. Tests that count rows (T9 findUnanswered, T12 daily cap) assert only on their own ids, or pick a unique day per run (random day in 2030+) for `now`, and clean up rows they seed in bulk (T12's 300 bot messages) — otherwise reruns flake — none.
- Ruling R3: code treats `botEnabled === false` as off; `null`/`undefined` count as on — an existing site-settings row may predate the column — none.

## Tasks

- Baseline at 5516160: unit 551/551, int 231/231 (2026-12-22).
- Task 1: dispatched (base 5516160, implementer aaa302a09f0876af5, sonnet)
- Task 1: implementer DONE_WITH_CONCERNS deb28a2 (concerns: no separate RED run; payload-types regenerated) — observations, sent to review (reviewer afeff0fbdeb043e9b, sonnet)
- Task 1: review Approved (0 Critical/Important). ⚠️ test evidence: controller re-ran inboxData.int 3/3 PASS. Parked minor: inbox_messages.conversation FK is ON DELETE SET NULL on a NOT NULL column (Payload default) — deleting a conversation errors instead of cascading; matters only if a cleanup task deletes conversations.
- Task 1: complete (commits 5516160..deb28a2, review clean)
- Task 2: dispatched (base deb28a2, implementer ad4521e6fd6349254, sonnet)
- Task 2: implementer DONE e3a2c0b (unit 574, tsc clean)
- Task 2: review (opus a301880ff0ac49c5d) Needs fixes: spec ❌ (truncated dropped by platform check; quota matched by substring not error.code), Important 1 (truncated events dropped). Entering fix loop.
- Task 2: minor (deferred): res.text() outside try at zernio.ts:123 — body-read timeout escapes SocialApiError
- Task 2: minor (deferred): POST /messages 200 `messageId` optional — need() throws `other` after a delivered send; fall back to messageIds[0]; need() hard-codes status
- Task 2: minor (deferred): non-whsec_ secrets sign as UTF-8 per Zernio; empty/short decoded key (<24 bytes) should be rejected
- Task 2: minor (deferred): comments with null from.id or truncated comment.received dropped silently; id without ':' becomes its own accountId
- Task 2: minor (deferred): tests lack +301 s future skew, non-numeric ts, 300 s boundary, known-answer vector, private 400 with 2018278 ordering case; env cleanup should use vi.stubEnv
- Task 2: minor (deferred): fixtures miss schema-required fields (zernioMessageId, attribution, direction, conversationId, senderId)
- Task 2: minor (deferred): private-reply 502 "usually delivered"; details.privateReplyOutcome/Consumed unread; 409 idempotency_conflict maps to `other` (plan-level)
- Task 2: fix round 1/5 (2 addressed, 0 open — truncated events parsed; quota by error.code; commits e3a2c0b..d604bc6)
- Task 2: minor (deferred): truncated message events have no platform; downstream accountId check (Task 6 webhook) must carry the Facebook-only filter
- Task 2: complete (commits deb28a2..d604bc6, review clean after 1 fix round)
- Task 3: dispatched (base d604bc6, implementer abe1179b71a983ed9, sonnet)
- Task 3: implementer DONE b845028 (int 240, unit 575, tsc clean)
- Task 3: review (sonnet a68c7ba022ef35f83) Needs fixes: Important 1 (save-then-update: partial failure makes pause/reopen unrecoverable on redelivery), Important 2 (lastMessageAt/lastInboundAt can move backwards). Entering fix loop.
- Task 3: minor (deferred): releaseBotLock has no owner token (expired lock reclaimed by B is freed by A)
- Task 3: minor (deferred): claimBotLock uses app-side now and strict `<` (undocumented)
- Task 3: minor (deferred): retry find in catch can mask the original error (store.ts:122,168)
- Task 3: minor (noted, plan-mandated): staff_app message forces status 'bot' (plan: bố trả lời = resolved, bot paused 12 h) — intended
- Task 3: fix round 1/5 (2 addressed, 0 open — side effects before insert + duplicate check first; monotonic GREATEST timestamps and pause; commits b845028..6b3a160)
- Task 3: minor (deferred): addMessage still touches lastInboundAt after insert; a crash between insert and touch leaves lastInboundAt stale (runBot's 24 h check could then say nothing_new) — narrow window
- Task 3: complete (commits d604bc6..6b3a160, review clean after 1 fix round). store.ts also exports hasMessage, pauseBotUntil, touchTimestamps.
- Task 4: dispatched (base 6b3a160, implementer a99ca682064264402, sonnet)
- Task 4: implementer DONE_WITH_CONCERNS 1c3e170 (unit 588, int 245/246; report file written by controller from final message). Pre-existing int failure: staffOverview.int "vừa xảy ra: tối đa 10…" fails on base too (shared DB accumulation suspected) — must be green on a fresh test DB before final verify.
- Task 4: review (opus a6cf2ce9297d27c23) Needs fixes: Important 1 (empty/whitespace turns sent to API → 400 after any earlier photo), Important 2 + spec ❌ (search link encoding left to the model). Entering fix loop.
- Task 4: minor (deferred): unknown tool / throwing searchProducts not returned as is_error tool_result
- Task 4: minor (deferred): post content and customer text not delimited as data in the system prompt (prompt-injection hygiene)
- Task 4: minor (deferred): trailing shop turn would be sent as prefill (400 on opus-5-5); messenger guarded by Task 5, web/comment callers not
- Task 4: minor (deferred): product index build loads all fields depth 1, no select (rebuild inside the 15 s budget)
- Task 4: minor (deferred): product index cache ignores which payload instance built it (comment it)
- Task 4: minor (deferred): no int test for the Còn hàng path (depends on stockQty readable under overrideAccess false)
- Task 4: minor (deferred): 20-turn unit test too weak; shared mutated messages array makes mock.calls inspection misleading
- Task 4: minor (deferred): empty NEXT_PUBLIC_SITE_URL silently yields relative links
- Task 4: minor (deferred): private_reply accepts empty texts
- Ruling R4: staffOverview.int "vừa xảy ra: tối đa 10…" fails only after several full int runs on the same persistent test DB (baseline on a fresh DB passed; Task 1 and Task 3 full runs passed; fails from the third run on, standalone too: expected voucher not in the top 10). The feed reads vouchers/orders only, which no inbox task touches → pre-existing rerun-unsafety of that test, not a regression — final verification runs the full int suite on a freshly recreated test DB container — if wrong, a real regression in the overview feed would be missed until that fresh run, which still catches it.
- Task 4: fix round 1/5 (2 addressed, 0 open — empty turns filtered; searchUrl built with encodeURIComponent; commits 1c3e170..73f2e5e)
- Task 4: minor (deferred): no test for all-turns-empty → handoff; q recomputed for searchUrl
- Task 4: complete (commits 6b3a160..73f2e5e, review clean after 1 fix round)
- Task 5: dispatched (base 73f2e5e, implementer ae1ee5539bae90360, opus)
- Task 5: implementer DONE_WITH_CONCERNS df6b5a4 (inboxRun 14/14, inbox int 29/29, unit 594, tsc+eslint clean)
- Task 5: Ruling R5: keep the unrequested "drop the draft when a newer customer message arrived during generation; the one rerun answers all" — it is what Review Focus 1 (one reply for a burst) means; plan step 10 alone leaves a 3rd burst message unanswered — costs one extra Claude call per burst; still capped at one rerun.
- Task 5: Ruling R6: a send failure must not leave the customer silently unanswered. (a) runBot step 5 and Task 9's findUnanswered decide "answered" ignoring messages that carry `error`; (b) on `temporary` keep status 'bot' AND notify the owner (also when the failed send was the handoff text). Deviates from plan step 9 ("temporary → no status change", no notify) — spec E/I demands handoff+notify when the bot cannot answer — costs an extra Zalo ping on transient Zernio errors.
- Task 5: Ruling R7: notifyText's reason and the inbox UI show Vietnamese labels, not codes: add `reasonLabel(code)` to copy.ts (unknown codes and free-text reasons from the hand_off tool pass through unchanged). ingest.ts imports PAUSE_MS from time.ts (DRY).
- Task 5: concern-rulings round done b5c4a4f (helpers lastDeliveredMessage<T>(messages): T|undefined, isUnanswered(messages): boolean in store.ts; unit 597, inbox int 30/30)
- Task 5: Ruling R8: bot idempotency key = `bot:<customer msg id>:<first 12 hex of sha256(text)>` — Zernio docs: same key + different body → 422 idempotency_key_reused, and a retry after `temporary` regenerates different text — costs nothing; identical retries still dedupe.
- Task 5: R8 done 5a18a91 (inboxRun 15/15, tsc clean). Sending Task 5 (73f2e5e..5a18a91) to review.
- Task 5: review (opus a4da706b8a7f8408f) Needs fixes: Important 1 (partly plan-mandated): rerun trigger is id-based but "answered" uses sentAt order, so a burst message with sentAt earlier than the bot reply but ingested later is never answered. Entering fix loop.
- Task 5: Ruling R9: the bot's logic (answered check, lastDeliveredMessage/isUnanswered, turns sent to Claude, rerun) orders messages by insertion order (id); display (Task 7/8) keeps sentAt order — insertion order is what the bot has actually seen — costs: Claude may see a late message after the bot's reply, which is the truth.
- Task 5: minor (deferred): LOCK_SECONDS 60 vs ~55 s worst-case pass; ownerless release + hashed key → double reply if the lock expires (consider 90–120 s or owner token)
- Task 5: minor (deferred): addMessage throwing after a successful send → next run regenerates text → different key → second reply (comment at least)
- Task 5: minor (deferred): owner notification repeats on every webhook/cron retry during a persistent `temporary` outage (Task 9 should not re-notify)
- Task 5: minor (deferred): `error: ''` treated as failed for disclosure but delivered for answered/turns — pick one rule
- Task 5: minor (deferred): WARN log noise in tests (spy on payload.logger.warn)
- Task 5: minor (deferred): two notification strings in run.ts:169 belong in copy.ts
- Task 5: minor (deferred): `as RunOutcome` cast at run.ts:54 hides the stale/canRerun invariant
- Task 5: fix round 1 implementer done dc4574b (recentMessages(payload, id, limit, order: sentAt|arrival = sentAt); bot row saved first with error "đang gửi" then sent; inboxRun 16/16, inbox int 31/31)
- Task 5: fix round 1/5 (1 addressed — R9 id order + reserved SENDING row; commits 5a18a91..dc4574b). Re-review (opus ad4dfc1be8ac9d24d) raised a pre-existing Important gap: final pass (no rerun left) can silently leave customer messages stored during its draft/send unanswered.
- Task 5: Ruling R10: (a) after the final pass's send, if customer messages with id > seenUpTo exist, notify the owner (reason code `khach_nhan_them`, label "khách nhắn thêm khi bot đang trả lời"); (b) load-bearing for Tasks 8/9: export `SENDING` and `isSending(m)` from store.ts (Task 8 shows "Đang gửi" vs "Gửi lỗi"), and make `recentMessages`'s `order` parameter required (no default) so Task 9 cannot silently use sentAt order — keeps R5's one-rerun cap — costs an occasional extra Zalo ping.
- Task 5: minor (deferred): id order is not commit order (ms window); test gap: row removal on non-temporary failure / non-SocialApiError not asserted; dropRow throwing masks the send error; lastMessageAt not rolled back after a dropped reservation
- Task 5: fix round 2 implementer done c3ff28f (recentMessages order required; SENDING, isSending exported from store.ts; khach_nhan_them notify; inbox int 31/31)
- Task 5: fix round 2/5 (2 addressed, 0 open — khach_nhan_them notify on final pass; SENDING/isSending exported, recentMessages order required; commits dc4574b..c3ff28f)
- Task 5: complete (commits 73f2e5e..c3ff28f, review clean after 2 fix rounds). Interfaces for later tasks: runBot(payload, id, deps): Promise<RunOutcome>; defaultRunDeps(payload); store.ts recentMessages(payload, id, limit, order: 'sentAt'|'arrival'), lastDeliveredMessage, isUnanswered (arrival order), SENDING, isSending; copy.ts reasonLabel.
- Task 6: dispatched (base c3ff28f, implementer ac7e5166928a00687, sonnet)
- Task 6: implementer DONE 0d9259e (inbox int 38, unit 598, tsc clean)
- Task 6: review Approved (sonnet a47bf4be2e53402bc). ⚠️ resolved by controller: payload/dist/utilities/createPayloadRequest.js never reads the body (no json/text/formData), handleEndpoints calls endpoint.handler(req) directly → req.text() gets the raw body; zernioSign came from Task 2 (R1); test:true → null covered by Task 2 tests.
- Task 6: minor (deferred): 20 ms tick() sleeps in inboxWebhook test; thin assertions (test-event stores nothing, resend stores one row, no 500 ingest-failure test); import order in payload.config.ts
- Task 6: complete (commits c3ff28f..0d9259e, review clean)
- Ruling R11: InboxThread messages carry `sending: boolean` (store.isSending); Task 8 shows "Đang gửi" for sending rows and "Gửi lỗi" only for other errors; handoffReason is shown through copy.reasonLabel — follows R10b — none.
- Task 7: dispatched (base 0d9259e, implementer a550352e05b4024ac, sonnet)
- Task 7: implementer DONE_WITH_CONCERNS 874b7b9 (observations: RED captured by hiding files after writing; list paging via two queries; unused now in setStatus; 404 on unknown conversation) — to review
- Task 7: review (sonnet a09d94f6b7f20ad4f) Needs fixes: Important 1 (list-order test breaks as the shared DB fills; conditional assertions). ⚠️ resolved: pauseBotUntil GREATEST (Task 3 review), humanAgent mapping (Task 2 tests), addMessage dedupe (Task 3), staffEndpoint 500 (existing respond.ts). Entering fix loop.
- Task 7: minor (deferred): no pagination test (page 2, waiting/rest boundary, total)
- Task 7: minor (deferred): endpoint tests cover only reply 400 (404s, 409/502 mapping, list/status 200 untested)
- Task 7: minor (deferred): staffReply sets status 'bot' before the pause — partial failure leaves the bot active right after a human reply (set pause first or one update)
- Task 7: minor (deferred): deep pages load skip+take rows; null lastMessageAt sorts first; findByID errors swallowed as not found; redundant count before staffReply; unused _now in setStatus
- Task 7: fix round 1/5 (0 addressed, 1 open — rows only marked done still accumulate future-dated in page 1 over dozens of runs; commits 874b7b9..1f1c2d6)
- Task 7: fix round 2 implementer done 759ef1c (afterAll deletes own messages+conversations; 3 consecutive passes). NOTE for the user: the implementer tried psql on the test container, auto mode blocked it, and it then removed 6 leftover future-dated test conversations through a temporary, uncommitted Payload spec — a workaround of a blocked command (test DB only, low risk) — report it in the final summary.
- Task 7: fix round 2/5 (1 addressed, 0 open — afterAll deletes own messages+conversations; commits 1f1c2d6..759ef1c)
- Task 7: minor (deferred): empty catch blocks in the cleanup; one test user per run accumulates
- Task 7: complete (commits 0d9259e..759ef1c, review clean after 2 fix rounds)
- Task 8: dispatched (base 759ef1c, implementer a59347af0ad6df3b8, opus)
- Task 8: implementer DONE_WITH_CONCERNS a2ab65c (unit 604, e2e inbox 5 + admin-shell 8, tsc/lint clean; extras: Ctrl+K go:inbox, STAFF_URLS entry, labels.ts, extra copy lines; e2e-prepare wipes conversations/messages) — to review
- PAUSED by the user (2026-12-22) while Task 8 review (a6ca4d9fea1466fe1, read-only) was running. Resume: read that review result, then fix loop or complete Task 8, then Task 9 (brief ready).
- Task 8: review Approved (opus a6ca4d9fea1466fe1, 0 Critical/Important). Extras judged harmless (Ctrl+K go:inbox, STAFF_URLS, labels.ts, hidden no-op buttons). ⚠️ recommend one FULL e2e run (serve.mjs now binds mock port 3298; e2e-prepare wipes inbox data for every spec) — do it at final verification.
- Task 8: minor (deferred): 401 shown as "thử lại" instead of the admin's session-expired sentence (ReplyBox.tsx:59-63, ThreadPanel.tsx:106)
- Task 8: minor (deferred): silent poll failures after first load; focus lost after Gửi (focus textarea); stale "Bot chuyển vì" after staff reply (staffReply keeps handoffReason; show only while waiting); thread always jumps to bottom on new message
- Task 8: minor (deferred): no live region for polled messages; Notice danger role=alert announces old "Gửi lỗi" rows (plan-mandated tone)
- Task 8: minor (deferred): mock port 3298 hard-coded (env override), no 'error' listener; crypto.randomUUID needs a secure context; pre-existing "new Date() while prerendering" warning on admin requests
- Task 8: complete (commits 759ef1c..a2ab65c, review clean)
- Still PAUSED by the user. Next on resume: dispatch Task 9 (brief ready at task-9-brief.md, base a2ab65c).
- RESUMED by the user (2026-12-22). Task 9: dispatched (base a2ab65c, implementer a5023d795fc4db212, sonnet)
- Task 9: implementer DONE cdf3f6f (inbox int 53, unit 604, tsc clean)
- Task 9: review Approved (sonnet afb0f53944658339a). ⚠️ resolved: isUnanswered ignores error rows and runBot returns 'quiet' (Task 5 review); null botPausedUntil matched (basic candidate rows have no pause and are found).
- Task 9: minor (deferred): no explicit cap on the candidate scan; no test for a 'quiet' outcome; no same-length wrong-header 401 test; mixed indentation in morning.ts
- Task 9: minor (deferred, deploy): up to 8 sequential bot runs — check the Vercel function max duration for /api/cron/inbox-morning at deploy (Task 14 deploy docs)
- Task 9: complete (commits a2ab65c..cdf3f6f, review clean)
- Task 10: dispatched (base cdf3f6f, implementer a6803e2c9d8d2dd2e, opus). Rulings carried: reuse shared machinery (no parallel copy); keys bot:/botp:; no disclosure on public replies; per-author rule counts delivered rows only; echo matching includes SENDING rows; private_reply_used → privateReplySent true, outcome replied, no notify.
- Task 10: implementer DONE_WITH_CONCERNS fdf2b6f (inbox int 63, unit 604, tsc clean). Concern rulings:
  - Ruling R12 (concern 2): an owner echo that matches a bot row whose send failed `temporary` clears its error — accept: the echo is proof Meta published the reply — none.
  - Ruling R13 (concern 3): when the per-author rule stops the bot (the author already got a delivered bot reply in this thread), set status 'waiting', handoffReason `binh_luan_tiep` (label "khách bình luận tiếp sau khi bot đã trả lời") and notify the owner once — a follow-up comment otherwise stays unanswered and the 05:00 cron wastes slots on it for 24 h — costs a Zalo ping per follow-up comment.
  - Concern 1 (reply id vs webhook comment id): both are documented as `{accountId}:{platformPostId}:{platformCommentId}`; added to Task 0 spike checks.
  - Concern 4 (privateReplySent per thread, not per comment): plan-mandated; minor (deferred).
- Task 10: R13 done 92133c0 (inbox int 63; controller re-ran full unit 604/604). Concern 6 (ms window between public reply and private row reservation) → minor (deferred), same class as Task 5's id-vs-commit-order note.
- Task 10: review (opus a8712888f0db0db5a) Needs fixes: Important 1 (private reply `temporary` never retried, thread stays bot), Important 2 (echo during SENDING then `temporary` → duplicate public reply or unique-constraint loop), Important 3 plan-mandated (echo detection depends on reply id == webhook comment id). Entering fix loop.
- Task 10: Ruling R14 (Important 3): OpenAPI describes both POST /comments/{id}/replies `id` ("The id to moderate, reply to or delete the new comment with") and webhook `data.object.id` (`{accountId}:{platformPostId}:{platformCommentId}`) as the same handle, but unverified — harden anyway: an owner comment whose text equals a bot/staff_inbox row in the same thread created within 120 s that already has a DIFFERENT externalId is `own_echo` with no write; also add to the Task 0 spike checklist — costs: an owner typing exactly the bot's text within 120 s is treated as an echo (negligible).
- Task 10: minor (deferred): private row reservation after the public send can hide a comment arriving during replyToComment (up to 10 s) — no khach_nhan_them notify
- Task 10: minor (deferred): R13 runs before the no-text check — a sticker "thanks" from an answered author pings the owner
- Task 10: minor (deferred, needs ruling at final review): forced no-text skip closes the whole thread even if an earlier comment from another author is unanswered
- Task 10: minor (deferred): Math.random dates in R13 test; no echo test against a staff_inbox row
- Task 10: fix round 1 implementer done 186558a (inbox int 67, unit 604, tsc+lint clean)
- Task 10: fix round 1/5 (3 addressed, 0 open — private failure hands off with nhan_rieng_loi; echo-then-temporary treated as delivered + tolerant externalId write; R14 echo with different id = own_echo no write; commits 92133c0..186558a)
- Task 10: minor (deferred): under R14 a late echo can attach to a later same-text SENDING row; if that send fails the re-read reports it delivered (no retry, no notify) — narrow
- Task 10: minor (deferred): tolerant write can drop the bot row in favour of a staff_app holder (text-normalised echo) → botAnswered misses it
- Task 10: minor (deferred): crash between echo attach and setRow leaves id+SENDING row; R14 never stores the echo's webhook id, so a redelivery after 120 s becomes staff_app + 12 h pause — verify Zernio id formats in Task 0
- Task 10: complete (commits cdf3f6f..186558a, review clean after 1 fix round)
- Task 11: dispatched (base 186558a, implementer abd292596e751b31b, sonnet). Rulings carried: keys staff:/staffp:; staff row externalId + replyToExternalId; no disclosure on staff private reply; private_reply_used → privateReplySent true + error; success private → privateReplySent true.
- Task 11: implementer DONE cab5d00 (inbox int 73, unit 604, e2e inbox 6, tsc+lint clean; latestCustomerMessage moved to store.ts, privateReplyOpen in time.ts)
- Task 11: review Approved (sonnet a56bf026f28b1b59b). ⚠️ resolved by controller: --radius-input exists (tokens.css:46); mock answers /comments/*/replies and /private-replies; afterAll deletes own messages+conversations.
- Task 11: minor (deferred): wrong hint "Đã nhắn riêng hoặc đã quá 7 ngày" when there is no target comment; "Trả lời công khai" disabled without explanation
- Task 11: minor (deferred): Ctrl+Enter / form submit always sends 'public' even when publicComment is false
- Task 11: minor (deferred): disabled-state hint not linked to the Nhắn riêng button (aria-describedby)
- Task 11: minor (deferred, candidate fix): permalink rendered as href without an https: scheme check (external data); slice(0,200) can split a surrogate pair; {' '} layout hack
- Task 11: minor (deferred): tests miss 200-char cut, disabled Nhắn riêng UI state, comment thread without customer comment, quota/temporary on comment sends
- Task 11: complete (commits 186558a..cab5d00, review clean)
- Task 12: dispatched (base cab5d00, implementer a873287541495f3e9, sonnet). Rulings carried: handoff → done + no Zalo notify; web-only prompt lines; daily cap scoped to web conversations; ipHash; history = last 20 arrival rows; far-future day per test + cleanup.
- Task 12: implementer DONE 46c8255 (unit 605, int inbox*+webChat 86, tsc+lint clean; cap query bounded to [vnDayStart, +24h))
- Task 12: review (opus a2f19b4f8f46d3ddf) Needs fixes: Important 1 plan-mandated (concurrent burst passes the per-IP limit and the 300/day cap: cap counts finished replies, rateLimited counts then inserts), Important 2 plan-mandated + spec ❌ (raw IP stored in request_logs.key, linkable to the session row), Important 3 (test leaves site-settings.zaloGreeting = 'Chào shop' → catalog.int.spec.ts:152 fails; botEnabled reset to true instead of previous). Entering fix loop.
- Task 12: Ruling R15: (a) daily cap = reserve-then-count: insert the bot row with an in-progress `error` marker (reuse store.SENDING) before calling Claude, count web bot rows in the VN day including reservations, over 300 → delete own reservation and return `limit`; on reply fill text + clear marker; on handoff/throw replace with WEB_HANDOFF_TEXT. Insert-then-count bounds passes exactly. (b) add `rateLimitedStrict(req, checks)` to rateLimit.ts (insert-then-count; rejected attempts also count) sharing internals with `rateLimited`; only chat uses it — existing callers (checkout, inquiry, lookup) unchanged. (c) rate-limit key `ip:<hashIp(ip)>` (export hashIp from webChat.ts or a small util). (d) tests restore site-settings fields to their previous values; one-off reset of the polluted test DB (zaloGreeting 'Chào cửa hàng', botEnabled true) via an uncommitted Payload Local API script, explicitly authorized by the controller. — costs: a reservation row may briefly count toward the cap. Note for the user: the 300/day cap is the real cost ceiling under abuse (~234k đ/day on Opus 5.5) — consider a lower cap or Haiku for web at deploy.
- Task 12: minor (deferred): unlabelled fallback reason 'khong_tra_loi_duoc'; zaloText starts with ". " when greeting empty; console.error noise in bot-error test; test gaps (>3 customer messages in zaloText, no conversation created on night/off/limit, cap day boundary, 20-row history and error-row skipping); same-session concurrency
- Task 12: fix round 1 implementer done 262faa4 (full int 33 files/320 passed incl. catalog + staffOverview; unit 605; one-off test-DB reset of site-settings run as authorized by R15(d), script deleted)
- Task 12: fix round 1/5 (3 addressed, 0 open — reserve-then-count cap; rateLimitedStrict; ip:<hash> key; settings restored; commits 46c8255..262faa4)
- Task 12: minor (deferred, candidate fix): a throw (or process death) between the reservation and its settle leaves a SENDING row with no text forever ("(không có chữ)" + "Đang gửi" in the thread, empty bot preview in the list); delete the reservation on any throw before deps.reply; same pattern in run.ts:225
- Task 12: minor (deferred): list preview shows the empty reservation during the Claude call; rateLimitedStrict duplicates the where/create of rateLimited; burst near the cap can falsely reject all; 20-request test never asserts ≥1 pass
- Task 12: minor (deferred, out of scope): the limit path now stores the customer message in a 'bot' web conversation that nobody answers; other endpoints (checkout, orderLookup, inquiry) still store raw IPs / phone in request_logs.key (pre-existing); clientIp trusts the first x-forwarded-for (pre-existing; fine on Vercel)
- Task 12: complete (commits cab5d00..262faa4, review clean after 1 fix round)
- Task 13: dispatched (base 262faa4, implementer af2003f7952d3071c, opus). Rulings carried: no dangerouslySetInnerHTML, only site-URL links become anchors; a11y focus/announce rules; no double submit; state kept per page view; e2e intercepts /api/chat.
- Task 13: implementer DONE 4b219d0 (chat.spec 14/14, repeat-each=3 42/42; full test:func 212 pass/1 skip; perf home LCP 1708 ms, PDP 1496 ms, CLS 0; tsc+lint clean). Concerns are design notes (dynamic import in state not React.lazy; native <dialog>; :has() lifts over CompareTray/BuyBox; randomUUID secure context).
- Task 13: review Approved (opus a56c79d7b189c20a8, 0 Critical/Important). ⚠️ reported results to be re-confirmed by the final full verification run.
- Task 13: minor (deferred, candidate fix): no client timeout on /api/chat (stalled connection leaves the widget busy) — AbortSignal.timeout(~45 s) → ERROR_TEXT
- Task 13: minor (deferred, candidate fix): production CSS keys on data-testid of CompareTray/BuyBox — expose stable data attributes
- Task 13: minor (deferred, candidate fix): "chưa bấm thì chưa tải" test listens but does not intercept /api/chat (could hit the real endpoint on regression)
- Task 13: minor (deferred): two "Đóng" buttons when ZaloFallback shows; Esc in the fallback closes the chat; .fallbackSlot > div overrides ZaloFallback internals; focus after link navigation lands on the new page's launcher; trailing punctuation set incomplete (”’»]>*); landscape phones get a tiny card; settle() waits on infinite animations; bottom-bar test can pass vacuously; no scroll lock; randomUUID without fallback on plain-http LAN; panel CSS in render-blocking CSS; mobile keyboard/viewport not verified on device; MegaNav vs z-41 card stacking unverified
- Task 13: complete (commits 262faa4..4b219d0, review clean)
- Ruling R16: Task 14's deploy steps reference `web/scripts/zernio-spike.mjs` and `docs/zernio-spike.md` (Task 0). Build Task 0 steps 1–2 now (script + owner checklist doc; extended with the checks collected during review: reply id vs webhook comment id format, sentVia of API sends incl. private replies, whether Meta Business Suite replies arrive as message.sent, HUMAN_AGENT tag, outside-window error shape, Zernio idempotency on failed responses); steps 3–5 (live run with the owner, fixtures from real payloads) stay parked — R0 — none.
- Task 0 (steps 1–2): dispatched (base 4b219d0, sonnet)
- Task 0 (steps 1–2): implementer DONE 5558152 (script + doc + fixtures README + .gitignore; node --check ok; no network)
- Task 0: review (sonnet ae122fb74d3e18a05) Needs fixes: Important 1 (setEnvLine adds a blank line per update; `export KEY=` not matched), 2 (section 3/4 row numbers mismatch), 3 (row 12 needs a deterministic replay: re-run row 6 with --key), 4 (listener saves unauthenticated unbounded bodies; long type crashes), 5 (doc doesn't ask to record response field names messageId/id/messageId). Entering fix loop.
- Task 0: minor (deferred): redact data.secret explicitly; non-atomic .env.local write; mixed line endings normalised; nextRawName collision; --key stripped anywhere in argv; ZERNIO_API_BASE read before loadEnvFile; row 8 wording; rows 5/11 duplicate; warn that --webhook twice creates two webhooks
- Task 0: fix round 1 implementer done b3f4d41
- Task 0: fix round 1/5 (5 addressed, 0 open; commits 5558152..b3f4d41). Controller checked: main-module guard exists (zernio-spike.mjs:281).
- Task 0: minor (deferred): unbounded count of invalid-<n>.json under a POST flood; nextRawName collision after deletes
- Task 0 (steps 1–2): complete (commits 4b219d0..b3f4d41, review clean after 1 fix round). Steps 3–5 parked for the owner (R0).
- Task 14: dispatched (base b3f4d41, implementer ac6303effb1bdbd6a, sonnet). Step 2 parked (R0). Authorized: recreate ONLY the postgres-test service before verify:code.
- Task 14: implementer DONE 8d054bd (verify:code exit 0 on a recreated test DB: unit 610, int 320, check:migrations OK, e2e func 212, perf home LCP 1652 ms / PDP 1364 ms / CLS 0; lint+tsc clean). Step 2 parked (R0).
- Task 14: review (sonnet a875e5486ee282385) Approved with 2 Important doc items: deploy.md:91 secret is written to web/.env.local not printed (owner can't follow); stale test webhook from the spike not mentioned. Entering fix loop.
- Task 14: minor (deferred): Meta "bot response setting" value unspecified (deploy.md:92); say no maxDuration is set today; bot-eval loads .env.local relative to cwd; data/ ignored only under web/
- Task 14: fix round 1/5 (2 addressed, 0 open; commits 8d054bd..2594aa9)
- Task 14: complete (commits b3f4d41..2594aa9, review clean after 1 fix round). Step 2 (real-question eval with Claude) parked for the owner (R0).
- ALL TASKS COMPLETE. Final whole-branch review: dispatched (merge-base 3a8fab8..2594aa9, opus).
- Final review (opus a1a871e61aab04399): With fixes. Critical 1 (Meta away-message echo mutes the bot), Important 1–6 (cron 24 h window; disclosure on human→bot; private reply promised per thread; widget AI notice; widget live on merge without switch; web cost ceiling = owner decision). Triage: 5 "fix before merge" items (res.text in try; privateReplySent per thread; zaloText ". "; client timeout; e2e intercept + blank ANTHROPIC_API_KEY).
- Ruling R17: one fix wave per final-fix-list.md: F1–F7, T1–T4, M1–M5. F6 = SiteSettings `webChatEnabled` default false + API also refuses when off (new additive migration). F7 = env `WEB_CHAT_DAILY_CAP` (default 300) and `BOT_MODEL_WEB` (default BOT_MODEL) — the owner picks values before go-live; the widget stays off until then — costs: a second migration on the branch.
- Ruling R18 (out of this wave, before go-live list for the user): comment no-text skip closes the whole thread (proposed: close only if no earlier customer comment is unanswered, else hand off); "Giao lại cho bot" does not run the bot; photo placeholder turn for Claude; one summary ping per cron run; staff comment replies without reservation; truncated message.sent (sentVia null) pauses the bot — revisit after the Zernio check — costs: these edge cases stay as is until then.
- Final fix wave: dispatched (base 2594aa9, opus)
- Final fix wave: DONE 391e577..adee3cf (verify:code exit 0 on a recreated test DB: unit 613, int 331, check:migrations OK, e2e 214 + 1 deliberate skip, perf home LCP 1512 ms / PDP 1104 ms). Decisions: "đã nhắn riêng ở nơi khác" marker row blocks further private replies; privateReplySent kept for display only; both migrations additive.
- Final fix wave: scoped re-review dispatched (2594aa9..adee3cf, opus)
- Final fix wave re-review (opus acbe3c39a8b6c55c1): all 16 items ADDRESSED, no new Critical/Important.
- Final: parked — lastShown shows marker rows (unsent private text) as the list's last line — Ruling: real but cosmetic; before go-live (exclude error = PRIVATE_USED_ELSEWHERE).
- Final: parked — AWAY_MESSAGE comparison has no Unicode normalisation — Ruling: before go-live, add .normalize('NFC') on both sides; spike row 13 will show it anyway.
- Final: parked — vercel.json `functions` key for the [...slug] route may need a glob like "src/app/(payload)/api/**/*"; per-conversation worst case ≈55 s (8 × 55 s ≈ 7.3 min) — Ruling: verify on a preview deploy before go-live.
- Final: parked — classifyError maps every 400 on a private reply to private_reply_used (now a permanent per-comment block) — Ruling: narrow to Meta's real error code after the Zernio check (pre-existing).
- Final: parked — staff private reply failing private_reply_used does not pause the bot — Ruling: can wait.
- Final: parked — nits: AWAY_MESSAGE spacing in copy.ts:13, "Không gửi" notice style, BOT_MODEL_WEB not trimmed — Ruling: can wait.
- FINAL REVIEW CLEAN (branch hop-thu head adee3cf).
