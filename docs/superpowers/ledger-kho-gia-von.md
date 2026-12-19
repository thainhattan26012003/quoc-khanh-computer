# Sổ theo dõi thực thi kế hoạch kho và giá vốn (đợt 2, phần 1)

Bản chép ledger subagent-driven-development ngày 19–20/12/2026: mọi phán quyết (Ruling), điểm Minor để sau và việc còn mở. Review cuối toàn nhánh: [review-kho-gia-von.md](review-kho-gia-von.md).

# SDD ledger — plan: P:/ba-kho/docs/superpowers/plans/2026-12-19-kho-gia-von.md

Spec: P:/ba-kho/docs/superpowers/specs/2026-12-19-kho-ke-toan-design.md (reachable).
Worktree: P:/ba-kho (branch kho-gia-von from main 87fb4a5). Docs commit a143a42.
Env: P:/ba-kho/web/.env.local copied from P:/ba/web, DATABASE_URL_TEST -> db qk_test_kho (container qk-postgres-test). web/media = junction to P:/ba/web/media (remove with rmdir before deleting the worktree). Test DB qk_test_kho to drop at cleanup.
User approval: "ok làm đi" (2026-12-19) to run plan 1 subagent-driven on branch kho-gia-von. No push, no merge to main without asking.

## Process rulings
- Ruling: implementers and reviewers are `general-purpose` subagents per SDD templates, not pstack:poteto-agent — the user chose the superpowers subagent-driven method; poteto-mode defers to user instructions — cost if wrong: none functional.
- Ruling: models — T1,T2,T3,T4 implementer opus; T5–T9 implementer sonnet; reviewers sonnet, opus for T1/T3/T4; final whole-branch review fable (most capable, per SDD final-review rule).
- Ruling: no `pnpm dev` / `next dev` by any subagent (shared dev DB qk-postgres-dev). Tests only: unit, int (qk_test_kho), e2e via playwright serve.mjs (forces test DB). If port 3100 busy use E2E_PORT=3200.

## Pre-flight scan

| Pair / task | Shared file or interface | Finding | Ruling |
|---|---|---|---|
| Global vs all | "Code ở p:\ba\web" | Work is in worktree P:\ba-kho\web | Ruling: all code and commands in P:/ba-kho/web — plan text predates the worktree — none |
| T1 self | tests vs Interfaces | Values recomputed by controller: bình quân 550000/1650000; dồn lẻ -100000,-100001,-100000; tồn âm cogsAdjust -400000 / -100000; hoàn 200000→2300000 avg 115000; KK -7; DK +2/450000; TL -600000/1600000 avg 106666.67 | consistent |
| T1→T2,T9 | roundVnd | T2 totals and T9 exVat import roundVnd from valuation.ts | consistent |
| T2 self | occurredAt "bắt buộc" vs existing writers | orderStock, productStock, excel create stock-movements without occurredAt until T3 rewires them → T2 would break existing int tests | Ruling: T2 gives occurredAt `defaultValue: () => new Date().toISOString()` (still required) — keeps T2 green before T3 — cost: none, T3 sets it explicitly |
| T2 self | migration NOT NULL column | Adding occurred_at NOT NULL to a populated table fails unless backfill precedes the constraint | Ruling: T2 edits the generated migration so occurred_at is added nullable, backfilled (step 1), then SET NOT NULL — spec requires the backfill — cost: none |
| T2 self | Step 4 test scope | Step 4 runs unit + khoSchema + check:migrations only, but T2 changes stockQty access, drops stockNote, adds required field → old int tests can break | Ruling: T2 Step 4 also runs full `pnpm test:int`, must be green — cost: a few minutes |
| T2↔T4 | vnDay | T2 vatRateOn needs VN-day logic; T4 lists vnDay in voucherTypes.ts | Ruling: T2 creates `vnDay(at: string \| Date): string` in src/lib/inventory/voucherTypes.ts and vat.ts imports it; T4 reuses it, does not re-create — avoids two VN-day implementations — cost: none |
| T2↔T3 | src/hooks/orderStock.ts | T2 adds vatRate snapshot in orderBeforeChange; T3 rewrites orderAfterChange | sequential, different hooks — consistent |
| T2↔T3 | productStock.ts / stockNote | T2 removes stockNote field; old productStockBeforeChange requires stockNote on stockQty change → server-side payload.update of stockQty throws until T3 (which makes it throw by design anyway) | consistent with spec "Tồn kho chỉ đổi qua phiếu kho"; T2 fixes tests that relied on stockNote |
| T3 self | lock modes | NO KEY UPDATE on products + payload.create of movement (FK key-share) are compatible | consistent |
| T3↔T4 | inTransaction, InventoryError, recordMovements, reverseVoucherMovements, assertOpen | T4 consumes exactly the T3 signatures | consistent |
| T3↔T6 | src/endpoints/excel.ts | T3 temporarily routes Excel stock deltas through recordMovements(manual_adjust); T6 removes the stock path | consistent |
| T4↔T5 | endpoints /:id/post, /:id/cancel, /:id/copy | T5 UI calls them | consistent |
| T4↔T6 | src/endpoints/vouchers.ts | T6 adds /template and /import beside T4's /:id/* routes (GET /template vs POST /:id/post: no clash) | consistent |
| T4↔T6..T9 | tests/helpers/inventory.ts | created T4 (newProduct, postPurchase), reused later | consistent |
| T6 self | Files list | Excel stock-delta tests also live in tests/int/hardening.int.spec.ts (importRows with atExport) — not in T6 Files | Ruling: T6 also updates/removes those Excel stock tests in hardening.int.spec.ts (and hardening-2 if present) — spec makes Excel Tồn view-only — cost: none |
| T7 self | printMeta, PrintDoc | tests name printMeta, Interfaces define it | consistent |
| T8↔T9 | reports.ts, reportData.ts, reportSheets.ts, endpoints/reports.ts, bao-cao page | T9 extends T8 files | sequential — consistent |
| T8 self | int numbers | controller recomputed: open 10/1000000, in 5/650000, out 4/440000 (order 3×110000, XH 1×110000), close 11/1210000 | consistent |
| T9 self | int assertions on shared DB | "lãi gộp tháng" totals include other tests' data in the shared test DB | Ruling: T9 asserts on the test product's row (group 'product'), not on totals — cost: none |
| T5, T7 | e2e | need an admin user; follow tests/e2e/staff.spec.ts login pattern | implementer follows existing pattern |

## Baseline
Baseline on a143a42 in P:/ba-kho/web: unit 244/244, int 89/89 (qk_test_kho, fresh push), check:migrations OK. e2e not run at baseline (memory: 120/120 on 32706b6); first e2e run is Task 5.

## Tasks
Task 1: dispatched (BASE a143a42, implementer opus. Rulings in dispatch: purchase_return residual → cogsAdjust when qtyAfter ≤ 0; costMissing = rate 0 for kinds other than purchase/purchase_return; restore per-unit falls back to current avg when the order has no cost entry.
Task 1: implementer DONE_WITH_CONCERNS, commit 3daf138 (unit 276/276). Rulings on its concerns:
- Ruling: restore/customer_return at stock ≤ 0 uses order cost for valueChange and cogsAdjust to keep valueAfter = qtyAfter × (order unit cost if qtyAfter > 0 else avg before) — keeps "qty 0 ⇒ value 0", same spirit as spec rule 4 — cost if wrong: one branch in replayChain.
- Ruling: costMissing stays false when qtyChange = 0 — no rate was used — none.
- Ruling: replayChain throws (naming the row id) on missing targetQty/unitCost or bad occurredAt — boundary validation; T3 must pass unitCost for every opening row (product-create opening uses 0) — cost: a T3 call site that forgets it fails loudly.
- Ruling: orderCost entry may go negative when a restore has no prior sale in the chain — T3 preloads orderCost from earlier rows, so this only happens on corrupt data — none.
- Parked: docs/spec.md lines 37 and 101 still list serial/bảo hành in đợt 2 (outside the brief's §4 scope) — fix in the final doc pass.
- Note: web/src/payload-types.ts shows a line-ending-only change in the worktree (not from this task); T2 regenerates and commits types.
Task 1: review dispatched (opus, package review-a143a42..3daf138.diff
Task 1 review: Approved, spec ✅. 1 Important (plan-mandated), 2 ⚠️, minors.
- Ruling (plan-mandated Important, precision): store unitCost, avgAfter (stock-movements) and avgCost (products) at FULL precision in the DB (Postgres numeric holds the double's shortest decimal; parseFloat on read gives the identical double); round to 2 decimals only for display/reports. Replaces Global Constraint "giữ tối đa 2 số lẻ khi lưu" — makes a partial revalue start from exactly the in-memory state, so recomputation is deterministic — cost if wrong: none, display unchanged. No change to T1 code. Carry into T2/T3 dispatches.
- Ruling (⚠️1): opening with unitCost 0 sets costMissing even when qtyChange = 0 — intended, an opening at 0 sets the whole stock value to 0 so cost is unknown — none.
- ⚠️2 (callers pass unitCost ex-VAT; TL default = original NM price): T4 owns it; carry into T4 dispatch.
- Task 1: minor (deferred): valuation.ts:78 `need` accepts undefined/NaN/numeric strings — T3 must parse raw-SQL numerics to finite numbers at the boundary (carried into T3 dispatch).
- Task 1: minor (deferred): costRow mutates orders via addToOrder (hidden side effect in otherwise pure step).
- Task 1: minor (deferred): tests miss — error message names row id; orderCost entry going negative (spec.ts:225); rule 4 partial fill (sale −5 @100000, purchase 2 @120000 → valueAfter −360000, cogsAdjust −100000); restore with order cost 0 → costMissing.
- Task 1: minor (deferred): value-conservation invariant in tests is tautological (cogsAdjust is the residual) — fine as mandated.
- Note: plan's `pnpm test:unit -- valuation` does not filter; use `pnpm test:unit <name>` / `pnpm test:int <name>` in dispatches.
- web/src/payload-types.ts line-ending change restored (git checkout).
Task 1: complete (commits a143a42..3daf138, review clean)
Task 2: dispatched (BASE 3daf138, implementer opus. Rulings carried: occurredAt default, migration NOT NULL after backfill, full precision, vnDay in voucherTypes.ts, full int suite, vatRates seed creates global row, CLI on test DB with PAYLOAD_MIGRATING=true.
Task 2: implementer DONE_WITH_CONCERNS, commit 62fdc83 (unit 283, int 97, check:migrations OK, tsc/lint 0). Concerns: audit pattern from Categories; applied T3's productStock rule early; occurredAt set by 3 existing writers; extras (voucher row lock in lockRows, service-only field access, supplier delete guard, defaultValue 0 on avgCost/stockValue, labels); NOT done: productBeforeDelete ignores voucher lines (raw NOT NULL error); VAT 0/5/8/10 cannot express KCT/KKKNT. qk_test_kho recreated. → straight to review (observations/scope).
- Ruling: VAT KCT/KKKNT distinction belongs to plan 3 (e-invoices) — no 0%-vs-exempt need in plan 1 reports — cost: a later enum widening.
- Ruling: T2 reviewer on opus (migration backfill on production data) — overrides the "sonnet" default for T2.
Task 2: review dispatched (opus, package review-3daf138..62fdc83.diff
Task 2 review: Approved, spec ✅ except a plan gap.
- Ruling (Important, plan gap — spec "Không được xảy ra" bullet 3): ledger rows deletable via Local API. Assigned to Task 3: stock-movements `beforeDelete` hook rejects unless req.context.purgeSample === true (set it in src/lib/sample/purge.ts); `beforeChange` (update) rejects unless req.context.ledgerService === true — spec requires a hook because Local API skips access — cost: none.
- Ruling (T2 implementer concern 5): productBeforeDelete ignores inventory-voucher lines → raw NOT NULL error when a product sits in a draft voucher. Assigned to Task 4 (vouchers): guard with a Vietnamese message — cost: small.
- ⚠️ rollout: a push-mode dev DB with existing stock_movements rows prompts on the new NOT NULL occurred_at → run `payload migrate` first. Carry into Task 6's docs/deploy.md section. ⚠️ Postgres ≥ 12 needed for ALTER TYPE ADD VALUE in a transaction (Supabase is 15+) — note in deploy.md too.
- Task 2: minor (deferred): orderStock.ts:54-55 snapshotVatRates dead branch — Payload merges saved vatRate into rows by id, so changing a line's product keeps the old product's rate; comment claims otherwise.
- Task 2: minor (deferred): rate lookup duplicated (voucherGuards.ts:31-39, orderStock.ts:59-63) + twin id helpers; could move to vat.ts.
- Task 2: minor (deferred): Orders.ts:83 lines.vatRate has no validateVatRate.
- Task 2: minor (deferred): khoSchema.int.spec.ts:123 status-spoof test asserts only .toThrow().
Task 2: complete (commits 3daf138..62fdc83, review clean)
Task 3: dispatched (BASE 62fdc83, implementer opus. Rulings carried: full precision, numeric parse at boundary, ledger immutability hooks (purgeSample / ledgerService contexts), (occurred_at,id) key, product-create opening unitCost 0, revalidate after commit, concurrency tests unchanged, no valuation.ts semantics change.
Task 3: implementer DONE_WITH_CONCERNS, commit 04f0f21 (ledger 10/10, int 107/107, unit 283, tsc/lint clean). Concerns (deliberate): scripts/e2e-prepare.ts passes purgeSample; orderAfterChange counts only sale/cancel_restore rows (so customer_return rows don't get re-sold); products locked before reading lock date (site_settings FOR SHARE) to avoid deadlock; revalue UPDATE batched by 1000; reverseVoucherMovements moves soldCount for reversed customer returns, 409 when no live rows. → review.
- Carry to Task 4: decide orderBeforeDelete behavior for orders that have customer_return rows.
Task 3: review dispatched (opus, package review-62fdc83..04f0f21.diff
Task 3 review: Needs fixes. 1 Important (delete of confirmed-then-cancelled order nulls order_id on ledger rows via FK → wrong restore cost on later backdated recompute). Fix round 1 dispatched to original implementer (FIX_BASE 04f0f21): refuse deleting any order with ledger rows.
- Task 3: minor → Task 4 (carry): orderStock.ts:112 filter (sale/cancel_restore only) over-restores on cancel after a KT return (2 sold, KT 1, cancel → +2). T4 must decide: forbid cancelling/editing lines once a live KT exists, or wanted = −qty + returned.
- Task 3: minor → Task 4 (carry): latent deadlock — KT post/reversal inserts rows with order_id (FK KEY SHARE on order) after locking products, while lockRows locks orders FOR UPDATE then products. T4 must lock referenced orders before products, same order as lockRows.
- Task 3: minor (deferred): ledger.ts:171-177 reverseVoucherMovements reads product ids before locks, no check that re-read rows' products are in the locked set (low risk: voucher row lock serializes).
- Task 3: minor (deferred): ledger.ts:177,298 ORDER BY occurred_at resolves to the to_char alias (text sort; correct by fixed width, can't use index) — alias occurred_iso.
- Task 3: minor (deferred): lockProducts duplicates lockRows lock(); productStockAfterChange reads doc.stockQty after afterRead (select-dependent); revalue throws on NULL snapshot rows (test-DB only); test gaps (ledgerService allow path, backdated row between sale and its cancel_restore, constant-avg concurrency test); purgeSample flag reused for e2e wipe.
Task 3: fix round 1 implementer DONE, commit 44f059b (deleteGuards 6/6, ledger 10/10, orders 27/27, int 108/108). Scoped re-review dispatched (sonnet, package review-04f0f21..44f059b.diff
Task 3: fix round 1/5 (1 addressed, 0 open — order delete refused once it has ledger rows; commits 04f0f21..44f059b)
Task 3: complete (commits 62fdc83..44f059b, review clean)
Task 4 rulings (carried into dispatch):
- Ruling: KT (customer_return) only for orders with status `completed` ("Chỉ nhận hàng trả cho đơn đã hoàn thành") — completed orders cannot be cancelled, which removes the T3 over-restore path (cancel after a KT) — cost: a return for a still-shipping order must wait until completed.
- Ruling: postVoucher/cancelVoucher for KT lock the referenced order FOR UPDATE before products (same order as lockRows: orders → products) — avoids FK KEY SHARE vs FOR UPDATE cycle — none.
- Ruling: productBeforeDelete also refuses products referenced by any inventory-voucher line (Vietnamese message) — T2 concern 5 — none.
- Ruling: TL line with empty unitCost and a sourceVoucher takes that NM voucher's unitCost for the same product; NM/TL unitCost is ex-VAT (T1 ⚠️2) — none.
Task 4: dispatched (BASE 44f059b, implementer opus.
USER REQUEST (2026-12-20): "bạn làm xong shutdown máy giúp tôi nhé" — when all tasks + final review are done: do NOT merge or push (keep branch kho-gia-von in P:/ba-kho), write final summary + memory, then `shutdown /s /t 120`. If blocked mid-way: record where and the question in this ledger, then still shut down.
Task 4: implementer DONE_WITH_CONCERNS, commit 3d6a6e0 (int 124/124, unit 301/301, tsc/lint clean).
- Ruling: backdated DK at start of its VN day (spec "đầu ngày … cho phiếu vào (DK, NM, KT)") although the plan brief says set → end of day — spec is binding — cost: one line in occurredAtFor.
- Ruling: accept KT guard (KT dated before the sale day refused; same-day KT moved to the sale's time) — keeps spec rule 3 (return at the order's sale cost) — cost: none.
- Accept: TL source must be a posted NM; joined error messages; code advisory lock after product locks (reviewer to check lock order).
Task 4: review dispatched (opus, package review-44f059b..3d6a6e0.diff
Task 4 review: Approved, spec ✅, no Critical/Important.
- Task 4: minor (deferred): vouchers.int.spec.ts:106 concurrent-numbering test uses one product, so product lock serializes and the advisory lock is untested — use a product per draft.
- Task 4: minor (deferred): vouchers.int.spec.ts:284 KT cancel soldCount test masked by GREATEST(0) clamp — assert soldCount 2 right after cancel.
- Task 4: minor (deferred): vouchers.ts:93-97,143 KT "not before sale day" uses the order's latest sale row of any product — filter by returned products.
- Task 4: minor (deferred): endpoints/vouchers.ts:13 ids above int4 → 500; reuse /^\d{1,9}$/ (src/lib/domain/ids.ts).
- Task 4: minor (deferred): endpoints/vouchers.ts:19 any 404 mapped to "Không tìm thấy phiếu" (e.g. missing TL source).
- Task 4: minor (plan-mandated): posting a cancelled voucher answers 409 "Phiếu đã ghi sổ" — Ruling: keep brief text; Task 5 UI derives buttons from status, not from error text — cost: misleading message only via raw API.
- Task 4: minor (deferred): userOf duplicates ledger.ts helper; deleteGuards third count could join Promise.all.
Task 4: complete (commits 44f059b..3d6a6e0, review clean)
Task 5: dispatched (BASE 3d6a6e0, implementer sonnet. Port 3100 held by foreign PID 57084 → e2e on E2E_PORT=3200. Ruling: UI buttons from saved status, not error text.
Task 5: implementer DONE_WITH_CONCERNS, commit 6047ef0 (kho.spec 2/2, staff.spec 4/4 alone; unit 301; tsc/lint clean). Concerns: staff quick-order times out when run together with kho.spec (cold dev compile); filter "kho" matches folder ba-kho (use "kho.spec"); no clean RED (first run timed out); e2e-prepare.ts now wipes inventory_vouchers + suppliers via SQL before products (accepted, test-only); Ghi sổ posts saved data while form has unsaved edits (correctness → fix before review); XH 5 at stock 0 posts fine.
- Pre-review fix sent to implementer: disable Ghi sổ while form modified + hint "Lưu phiếu trước khi ghi sổ" + e2e assertion.
- Ruling (new rule, carried into Task 6 dispatch since T6 touches vouchers endpoints): XH and TL must not drive stock negative at their own position — after recordMovements, if any of the voucher's live rows has qtyAfter < 0, throw InventoryError(400, "Không đủ tồn để xuất: {sku} còn {n}") and roll back. Sales/orders may still go negative (preorder) — spec rule 4 — cost: an XH/TL backdated before a later sale could still be valid at post time and later become negative after another backdated voucher; acceptable.
- Note for later dispatches: e2e filters must be file names (kho.spec, in-phieu.spec), not words matching "ba-kho".
Task 5: pre-review fix done, commit 5a5269b (useFormModified gate; kho.spec 2/2, staff.spec 4/4). Review package review-3d6a6e0..5a5269b.diff
Task 5: review dispatched (sonnet
Task 5 review: Needs fixes — 1 Important (empty cancel reason shows "Nhập lý do hủy" instead of required "Cần lý do hủy phiếu"; e2e asserts only visibility). Fix round 1 sent to implementer (FIX_BASE 5a5269b).
- Task 5: minor (deferred): VoucherActions.tsx:178 setBusy(false) before done() → re-enabled buttons until refresh; double "Chép" can create two drafts — keep busy on success.
- Task 5: minor (deferred): copy response without id navigates to /undefined; cancelled voucher with empty cancelReason renders "Đã hủy: "; hint not linked via aria-describedby; dialog state not reset on Esc.
- Task 5: minor (deferred): kho.spec doesn't check stock/avgCost after cancel; overflow check only post-state at page level; vouchers created via API not form UI.
Task 5: fix round 1 implementer DONE, commit 2e8b905 (kho.spec 2/2). Re-review dispatched (haiku
Task 5: fix round 1/5 (1 addressed, 0 open — exact "Cần lý do hủy phiếu" text + e2e assertion; commits 5a5269b..2e8b905)
Task 5: complete (commits 3d6a6e0..2e8b905, review clean)
Task 6: dispatched (BASE 2e8b905, implementer sonnet. Carried: hardening Excel stock tests, XH/TL no-negative rule + tests, deploy.md migrate/PG12 notes, opening price ex-VAT, import creates draft only.
Task 6: implementer DONE_WITH_CONCERNS, commit 50e8474 (unit 312, int 129, tsc/lint clean). Concerns: int tests not run RED first; /nhanh/excel not browser-checked (full e2e at Task 9). → review (sonnet).
Task 6: implementer agent stopped after its DONE report (had lingering background work; tree clean, no leftover node). Review dispatched (sonnet
Task 6 review: Needs fixes. 1 Important plan-mandated + 1 confirmed spec gap.
- Ruling (plan-mandated, opening template prefill): prefill Số lượng only when stockQty > 0, empty otherwise; qty without price stays an error; deploy.md wording updated; int round-trip test (download template → upload unchanged → 400 only for stocked row; fill price → draft DK with one line) — brief's "điền sẵn tồn hiện tại" made untouched 0 rows fail the whole upload — cost: none.
- Confirmed gap (⚠️): created product with Tồn ≠ 0 gets no warning; spec requires the warning for every row whose Tồn differs from current stock → fix in round 1.
- Fix round 1 sent to implementer (FIX_BASE 50e8474).
- Task 6: minor (deferred): counts like 1e20 pass Number.isInteger → DB 500 on create (no partial import) — cap qty/cost in parseCount/parseVndCell.
- Task 6: minor (deferred): assertCovered checks only the posted voucher's own rows; a backdated XH can push a later XH/TL below zero unnoticed (within ruling) — document.
Task 6: fix round 1 implementer DONE, commit 3e9cca1 (voucherSheets 10, voucherExcel 8, excel 19, int 130).
Task 6: re-review dispatched (haiku
Task 6: fix round 1/5 (2 addressed, 0 open — opening template blank at stock 0 + round-trip test; create-row Tồn warning; commits 50e8474..3e9cca1)
- Task 6: minor (deferred): round-trip test asserts contains/not-contains, not "only the stocked row"; fix report gives counts not raw output; create-path warning pushed before create (same as update path); unit test name slightly stale.
Task 6: complete (commits 2e8b905..3e9cca1, review clean)
Task 7: dispatched (BASE 3e9cca1, implementer sonnet. Rulings: cancelled voucher prints original rows (reverses IS NULL); drafts watermark NHÁP (KK draft uses current stock); order slip unit cost from live sale rows, order new→NHÁP, cancelled→ĐÃ HỦY; dd/mm/yyyy VN.
Task 7: implementer DONE_WITH_CONCERNS, commit 56bd089 (unit 329, e2e in-phieu 3/3, tsc/lint clean). Concerns: no e2e RED; added optional PrintDoc.postedAt for KK time (accepted); print CSS untested; dev logs usePathname outside Suspense (root layout) — risk for prod build, reviewer + Task 9 prod e2e to check; total = ex-VAT amounts (accepted: inventory value excludes deductible VAT).
Task 7: review dispatched (sonnet
Task 7 review: Approved, spec ✅, no Critical/Important. Build structure mirrors nhanh/excel (usePathname logs come from root layout, also on existing /nhanh pages) — prod build verified at Task 9.
- Task 7: minor (deferred): printData.ts:602 .catch(() => null) turns DB errors into 404.
- Task 7: minor (deferred): PrintSheet.tsx:322 company address/MST silently omitted when site-settings empty (Điều 16.1 needs them) — owner must fill settings; consider placeholder.
- Task 7: minor (deferred): cancelled order slip prints 0 prices (per ruling); money.spec could pin 1 000 000 005 and 10 005 000; loose 404 regex in in-phieu.spec; no unit tests for voucherPrint/orderPrint branches.
Task 7: complete (commits 3e9cca1..56bd089, review clean)
Task 8: dispatched (BASE 56bd089, implementer sonnet. Rulings: live rows only, opening = last live row before from (VN), unitCost display ≤2 decimals, e2e smoke bao-cao.spec on 3200, SKU search for thẻ kho, only nxt/the-kho tabs.
Task 8: implementer DONE_WITH_CONCERNS, commit a593412 (unit 339, int 137, e2e bao-cao 2/2, tsc/lint clean). Concerns: dev log "unstable new Date() while prerendering" at payload.auth (same on existing /nhanh pages; prod build at T9); anonymous redirect streams under Suspense (45s e2e timeout); missing-cost flag = any costMissing row up to period end (correctness); untruncated SKU list; printData.company() exported (accepted); unit RED after implementation.
- Ruling (pre-review fix): missing cost = LAST live row up to period end has (qtyAfter ≠ 0 and valueAfter = 0) or costMissing; int tests for opening-at-0 listed, preorder-then-purchase not listed, priced purchase not listed. Warning capped at 20 SKUs + "và {n} mã khác". Sent to implementer.
Task 8: pre-review fix done, commit 5e8f47d (unit 11, int inventoryReports 9, int 139). Review package review-56bd089..5e8f47d.diff; reviewer opus (money reports).
Task 8: review dispatched (opus
Task 8 review: Needs fixes — 1 Important (positive cogsAdjust filed under Nhập on the stock card vs Xuất on NXT summary). Fix round 1 sent to implementer (FIX_BASE 5e8f47d).
- Task 8: minor (deferred): reportData.ts:47,61,98 uses cancelled = false while ledger uses cancelled IS NOT TRUE (nullable column) — align predicates.
- Task 8: minor (deferred): three report queries without a common snapshot (REPEATABLE READ) — a concurrent backdated post can mismatch opening vs movements for one load.
- Task 8: minor (deferred): reportSheets.ts:108 '#,##0.##' shows "110,000."; hard-coded 'Cái' unit column; stock-card date as text (not sortable).
- Task 8: minor (deferred): duplicated helpers (num/isoOf vs ledger.ts, dmy twice, id regex twice, {payload} cast for dbOf); inline styles page.tsx:232,239.
- Task 8: minor (deferred): test gaps — VN midnight boundaries, stock-card Excel values, "closing = stockQty" test doesn't compare stockQty; e2e redirect needs 45s timeout; dev log "new Date() while prerendering".
Task 8: fix round 1 implementer DONE, commit da4998d (unit inventoryReports 14, int 9).
Task 8: re-review dispatched (haiku
Task 8: fix round 1/5 (1 addressed, 0 open — cogsAdjust line in Xuất on stock card; commits 5e8f47d..da4998d)
Task 8: complete (commits 56bd089..da4998d, review clean)
Task 9: dispatched (BASE da4998d, implementer sonnet. Rulings: own-row assertions, revenue/COGS/writeOff/stocktakeDiff definitions, live predicate cancelled IS NOT TRUE, bao-cao e2e extended, full verification incl. prod e2e on 3200 (perf rerun once if only perf fails), check:migrations.
Task 9: implementer DONE_WITH_CONCERNS, commit 4c6b344 (lint 0 err, tsc clean, unit 349, int 147, check:migrations OK, dev e2e bao-cao 3/3). `next build` FAILS: Route "/nhanh/in/phieu/[id]": usePathname() in a Client Component outside <Suspense> (MegaNav.tsx:15, BottomBar.tsx:18 in the store shell) — Task 7 code; prod e2e + perf not run. Minor notes: multi-line same product uses first line's VAT rate; sale row without order line → revenue 0; dashboard grossProfitMonth excludes losses.
- Ruling: build failure is a Task 7 defect (Critical for deploy) → Task 7 fix round 1 to its original implementer, run in parallel with the read-only Task 9 review (different files). The fixer also runs the full prod e2e + perf after the build passes.
Task 7: build fix round 1 sent to original implementer (FIX_BASE 4c6b344), incl. full prod e2e + perf. Task 9: review dispatched (opus in parallel, told not to run int/build/e2e.
Task 9 review: Approved, spec ✅, no Critical/Important (prod build excluded per ruling 4 — being fixed under Task 7).
- Task 9: minor (deferred): reportData.ts:162 sale row whose order line was removed later gets revenue 0 → cross-period misallocation (−C then +C instead of R−C, −(R−C)); suggest a warning like missingCost.
- Task 9: minor (deferred): dashboard.int.spec.ts:85 grossProfitMonth only type-checked; null vat_rate → 0% silently (reportData.ts:143,211); multi-rate same product uses first line's rate.
- Task 9: minor (deferred): duplicated types/helpers (grossProfit return type ×3, PeriodQuery = LedgerQuery, z twice, SALE_REASONS as SQL string); `Profit` type and component share a name; category grouped by name (plan-mandated shape); invoice list filters with to_char (no index); NM without invoice no still yields VAT row (flag); weak arrayContaining assertion inventoryReports.int.spec.ts:298.
Task 9: complete (commits da4998d..4c6b344, review clean; prod build pending Task 7 fix round)
Task 7: build fix round 1 implementer DONE_WITH_CONCERNS, commit be25f0f. Root cause: print pages lacked `export const instant = false` (pattern of dat-hang/[code], tu-van/[slug], san-pham/[slug]); bao-cao needed nothing. next build passes. Prod e2e func: 121 passed, 7 failed (effects.spec.ts / effects-pdp.spec.ts: PDP thumbnail hover, compare at 390px, 3-photo card hover, build picker) — same in two runs, not compared to main. Perf alone: 2 passed (home LCP 1800 ms, PDP 1532 ms). in-phieu e2e now scoped to #main (prod streaming leaves a hidden duplicate outside #main). tsc/lint clean, unit 349.
- Next: scoped re-review of be25f0f (haiku) + investigation agent (opus, read-only on branch) comparing effects specs on main 87fb4a5 vs branch head.
Task 7 build fix: re-review dispatched (haiku. Effects e2e investigation dispatched (opus: baseline worktree P:/ba-kho-base @87fb4a5, db qk_test_base, media junction (rmdir junction before worktree remove), port 3300.
Task 7: build fix round 1/5 (1 addressed, 0 open — `instant = false` on both print pages; commits 4c6b344..be25f0f)
- Task 7: minor (deferred, pre-existing): hidden duplicate render outside #main on streamed pages in prod build — matches the parked follow-up in project memory (CartProvider post-mount context update → hidden duplicate boundaries on listing/tim-kiem); in-phieu e2e scoped to #main.
Effects e2e investigation (opus): 6/7 failures pre-existing in this environment — shared media junction: P:/ba/web/media already holds e2e-gallery-1/2/3 and pc-10/20 from qk_test, so Payload's getSafeFileName saves this DB's photos as -4/5/6, pc-11/21 while specs expect exact names; main 87fb4a5 fails the same 6 with the shared folder; with private media main 120/120. 1/7 branch-caused: effects.spec.ts:45 compare at 390 — new kho/in-phieu specs create published products without specs; /search-index.json newest first → first 3 have no spec rows. Side: in-phieu.spec.ts:65 strict-mode 2 matches once. Cleanup: junction removed first, P:/ba/web/media back to 1953 files, qk_test_base dropped, no processes; folder P:/ba-kho-base left on disk (permission-blocked delete; no outward links) → user deletes by hand.
- Ruling: fold the e2e fixes into the final-review fix wave: (1) e2e-prepare gallery/pc file names include the test DB name (+ specs that reference them) so worktrees sharing media don't collide; (2) effects.spec compare picks products with spec rows/category (precedent 86ac172) and inventory e2e specs create their products as draft (not published) so they don't leak into storefront specs; (3) in-phieu.spec.ts:65 scoped locator — cost: test-only changes.
- Note: branch e2e runs left extra test images in P:/ba/web/media (-4/5/6, pc-11/21 etc. via the junction) — harmless clutter, mention to user.
All 9 tasks complete. Final whole-branch review dispatched (fable, package review-87fb4a5..be25f0f.diff, report → final-review.md.
Final review (fable): With fixes — 0 Critical / 8 Important / 16 Minor. Report final-review.md. Rulings for the single fix wave:
- Ruling (I1): refuse changes to order lines (product, qty, unitPrice, vatRate, add/remove) once the order is `completed`; message "Đơn đã hoàn thành: không sửa dòng hàng. Khách trả hàng thì lập phiếu Khách trả hàng." — completed is final and KT is the correction path — cost: a typo on a completed order needs a KT.
- Ruling (I2): purge refuses when any inventory-voucher line names a sample product (list voucher codes); check bulk-delete errors; deploy.md: purge before any voucher — none.
- Ruling (I3, smaller alternative): refuse line changes on an order that has any live ledger row dated ≤ lockedThrough ("Đơn thuộc kỳ đã khóa sổ, không sửa dòng hàng."); lãi gộp warns about sale/cancel_restore rows without a matching order line (revenue 0). Revenue snapshot on ledger rows deferred — cost if wrong: price/line edits in OPEN months still move revenue between days of the open period; accountant must lock a month before filing it.
- Ruling (I4): loadSaleLines returns count + SKUs of cost_missing sale rows; warning on lãi gộp tab + Excel; dashboard note under "Lãi gộp tháng này" — none.
- Ruling (I5): replace the T8 last-row rule: walk live rows to period end; set flag on a cost_missing inflow (qtyChange > 0); clear on opening with unit_cost > 0 or when qtyAfter ≤ 0; preorder-then-purchase stays unlisted — cost: one more SQL/JS pass.
- Ruling (I6): "In phiếu xuất kho" link (new tab) in OrderStatusAction for confirmed/shipping/completed/cancelled (component must render for completed/cancelled too) — none.
- Ruling (I7): go-live gate, not a merge gate — document the staging rehearsal (1,100-line DK import, admin render/save, post timing, function region, mitigation: split drafts ≤ 200 lines) in deploy.md — cost: rollout risk until rehearsed.
- Ruling (I8a): edit the unreleased kho_gia_von migration: reconciling row occurred_at = just before the product's earliest row (earliest − 1 ms) or product created_at when it has none; recompute qty_after — migration has not run in production — cost: none.
- Ruling (I8b–e): deploy.md gains DK date guidance, the migrate→deploy window warning (don't process orders), numbered opening-voucher launch step, "Khóa sổ" how-to, VAT 2027 row note, rehearse migration on a prod copy.
- Ruling (fix-before-merge minors, per triage): orderStock re-snapshots vatRate when a line's product changes; Orders lines.vatRate validate; voucher endpoint ids /^\d{1,9}$/; VoucherActions keeps busy on success; reportData uses cancelled IS NOT TRUE; thẻ kho unit-cost number format; posting a cancelled voucher answers 409 "Phiếu đã hủy".
- Ruling (review minors included): M1 purchase_return leaving qtyAfter>0 & valueAfter<0 → value 0, rest to cogsAdjust (+ test); M2 copy keeps original docDate when after lockedThrough else today (overrides plan "hôm nay"); M3 order slip date = confirmedAt ?? createdAt, amounts from ledger value; M5a refuse deleting an order any voucher names; M6 KK/DK qty field description + "In phiếu" on drafts; M7 lãi gộp "trong đó: Điều chỉnh giá vốn tồn âm" line (plan Review Focus 2); M8 stocktake print Thừa / Thiếu columns; M10 index (product_id, occurred_at, id) via a NEW migration; M11 productStock guard also blocks avgCost/stockValue server writes; M12 e2e gallery/pc file names include the test DB name (+ specs); M13 kho/in-phieu e2e products created as draft + compare test picks products with spec rows; M14 in-phieu.spec scoped locator at :65 and assert post.ok() instead of UI fallback; M15 one int test walking purchase → preorder sale → backdated purchase → order cancel → KT → XH → KK → voucher cancel → copy → repost asserting product, NXT, thẻ kho, lãi gộp, dashboard agree (write it FIRST); M16 docs/spec.md lines 37, 101.
- Deferred (can wait): M4 user deletion blanks who (3 accounts, rare); M5b voucher-save vs bulk product edit lock cycle; M9 negative Nhập/Xuất display; and every ledger minor triaged "can wait" in final-review.md.
Fix wave dispatched (opus, FIX_BASE be25f0f, report → fix-wave-report.md.
Fix wave: DONE_WITH_CONCERNS, commits be25f0f..adfeae9 (12). Verification at adfeae9: lint 0 err (6 pre-existing warnings), tsc clean, unit 356/356, int 157/157, check:migrations OK, prod e2e functional 128/128 (all 7 effects now pass), perf 2/2 (home LCP 1756 ms, PDP 1484 ms).
- Partly: M10 index is (product_id, occurred_at) — Payload compound indexes cannot include `id`; ledger.ts alias renamed occurred_iso so ORDER BY uses the column.
- Concerns: I3 smaller alternative (open-month edits still move revenue — per ruling); I5 moves preorder sale from NXT warning into the lãi gộp warning; I7, I8e documented only; I8a SQL tested by hand on a scratch DB only; I6 slip link on cancelled orders only if confirmed before.
- Scoped re-review of the wave next (opus).
Fix wave scoped re-review dispatched (opus, package review-be25f0f..adfeae9.diff
Fix wave re-review (opus): all items ADDRESSED, no new Critical/Important. Residual minors adjudicated:
- Parked — M2 side effect: "Chép thành phiếu mới" on a POSTED (not cancelled) voucher keeps the old docDate; copying last month's NM as a template and posting it unchanged backdates and re-costs later sales — Ruling: real, owner decides; recommended follow-up: keep the original date only when the source voucher is cancelled — cost if left: an accidental backdated purchase (visible on thẻ kho, reversible by cancel).
- Parked — dashboard note "số này cao hơn thực tế" counts every cost-missing sale row, incl. preorders already settled by cogs_adjust in the same month — Ruling: cosmetic over-warning, can wait — cost: a needless warning.
- Parked — "Trong đó: Điều chỉnh giá vốn tồn âm" also sums M1 purchase-return residuals — Ruling: label imprecise, can wait — cost: label only.
- Out of scope: redundant single-column index on stock_movements.product_id; I7 and I8e remain go-live gates (need staging + prod copy).
Final review clean; fix wave reviewed. Branch head adfeae9.
