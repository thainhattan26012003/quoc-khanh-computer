# Final whole-branch review — kho-gia-von (87fb4a5..be25f0f)

Reviewer: final pass (fable), 2026-12-20. Read-only on the checkout; this file is the only thing written (`.superpowers/` is git-ignored).

## How this was reviewed

Five passes, all by me, no subagents:

1. Spec, plan, progress ledger (every ruling and deferred minor), effects-investigation.
2. Money core, read in full from the working tree: `valuation.ts`, `ledger.ts`, `vouchers.ts`, `voucherTypes.ts`, `tx.ts`, `errors.ts`, and the hooks `orderStock.ts`, `productStock.ts`, `lockRows.ts`, `ledgerGuards.ts`, `voucherGuards.ts`, `deleteGuards.ts`.
3. Schema and rollout: the migration `.ts`, collections, `SiteSettings`, `payload.config.ts`, `purge.ts`, `e2e-prepare.ts`, `seed.ts`, `docs/deploy.md`.
4. Reports, print, dashboard, Excel, admin UI: `reports.ts`, `reportData.ts`, `reportSheets.ts`, `endpoints/reports.ts`, `endpoints/vouchers.ts`, `endpoints/excel.ts` (diff), `voucherSheets.ts`, `printData.ts`, `PrintSheet.tsx`, both print pages, `bao-cao/page.tsx`, `VoucherActions.tsx`, `dashboard.ts`.
5. Tests and docs: the three new e2e specs in full, int test names and selected bodies, helpers.

Skimmed only: the migration `.json` snapshot, `payload-types.ts`, CSS modules, `docs/hoi-ke-toan.html` (checked for external resources: none), unit test bodies. Not re-verified: the legal claims in `docs/research-kho-ke-toan.md`.

Two facts were checked by reading Payload 3.96.0 in `node_modules` rather than assumed: on update, a field missing from the incoming data falls back to the saved value before collection `beforeChange` runs (so the voucher totals survive posting, as `vouchers.int.spec.ts:99` asserts); a bulk `payload.delete` collects per-document hook errors in `errors` and does not throw (this matters for the purge finding).

One thing was run: a scratch script outside the repo that imports the pure `replayChain` (no DB, no build) to confirm three numeric scenarios quoted below. Nothing else was executed. Where a doubt needs a DB, the exact test is named.

---

### Strengths

- **One path for stock.** Orders, vouchers, a product created with stock and the Excel flows all go through `recordMovements` / `reverseVoucherMovements`. `adjustStock.ts` is gone, `productStockBeforeChange` refuses any other `stockQty` write even with `overrideAccess`, and the Excel Tồn column is view-only with the exact spec string.
- **The valuation function is pure, small and well specified.** `replayChain` implements the spec's five rules; `cogsAdjust` is derived as the residual, so "start + Σ(valueChange + cogsAdjust) = end" holds by construction. The full-precision ruling (store `unitCost`/`avgAfter`/`avgCost` unrounded) makes a partial re-cost start from exactly the in-memory state; `differs()` then rewrites only rows that really moved.
- **Backdating is handled at the right place.** `occurredAt` is computed before the product lock is taken, yet `revalue` always starts at the new row's `(occurredAt, id)` key and re-costs everything after it, so a writer that waited on a lock still lands correctly behind or in front of what committed meanwhile.
- **Lock order is written down and followed**: voucher row → order row (KT) → products ascending `FOR NO KEY UPDATE` → `site_settings FOR SHARE` → advisory code lock last. I traced orders (create, update, delete), products (single, bulk), vouchers (draft save, post, cancel, copy), settings save and the code counter: no cycle in any normal path (two rare corners under Minor 5).
- **Immutability is enforced by hooks, not access**, as the spec requires: posted/cancelled vouchers (`voucherGuards`), ledger rows (`ledgerGuards`), orders with ledger rows, products on vouchers, suppliers on vouchers. REST cannot set `req.context`, so the service flags are not forgeable from outside.
- **Month lock**: every ledger writer checks the earliest instant under the product locks; `revalue` has a second guard on changed rows; `FOR SHARE` on the settings row closes the race with a lock-date save.
- **Reports agree with each other by construction**: NXT and thẻ kho use the same `split()` and the same treatment of `cogsAdjust` (after the T8 fix), closing = opening + in − out, and lãi gộp takes COGS from the same rows.
- **No public exposure found**: `avgCost`/`stockValue` are `staffOrServer`, storefront code maps products to DTOs, no client component takes a Payload `Product`, `lockedThrough`/`vatRates` are staff-read, every new endpoint and page checks the user before reading data, print/report pages are `noindex`.
- **Copy matches the spec's exact strings** (voucher types, statuses, buttons, all eight error strings checked one by one).
- The migration adds `occurred_at` nullable, backfills, then sets NOT NULL; it uses no new enum value in the same transaction; the T2 implementer exercised the backfill on old-shape data by hand.

---

### Issues

#### Critical (Must Fix)

None found.

#### Important (Should Fix)

**I1. A line edit on an order after a customer return restores the same units twice (phantom stock).**
`web/src/hooks/orderStock.ts:110-113` (the `prior` query counts only `sale` and `cancel_restore`), no line guard in `orderBeforeChange`, `Orders.ts` leaves `lines` editable in every status.
The T4 ruling closed the T3 over-restore path with "KT only on completed orders, which cannot be cancelled". Cancelling is blocked, but editing lines is not: `orderAfterChange` reconciles on every save. Sequence: completed order, 2 units; KT returns 1 (stock +1); staff then edits the order line 2 → 1 so the order matches what the customer kept (a natural thing to do) → `wanted = −1`, `current = −2` → `cancel_restore +1` → stock +1 again. Confirmed on the pure chain: purchase 5, sale 2, KT 1, restore 1 → 5 units in stock after the customer kept 1, value 500 for 4 real units, order cost entry at qty −1.
Why it matters: stock, stock value and COGS are wrong after two individually reasonable actions; nothing warns.
Fix: in `orderBeforeChange`, refuse a change of product or quantity on lines once the order is `completed` (message pointing to "Khách trả hàng"), or at least once the order has a live `customer_return` row. Do not add `customer_return` to `current`: that would re-sell the returned unit on any later save.
Test to add (`tests/int/vouchers.int.spec.ts`): NM 5, completed order qty 2, post KT 1, `payload.update` the order line to qty 1 → expect a refusal and `stockQty` 4.

**I2. The sample purge deletes ledger rows that belong to posted vouchers, silently, and then fails to delete the product.**
`web/src/lib/sample/purge.ts:68-75`.
The purge refuses up front when an order names a sample product, but has no such check for inventory vouchers. If any sample product sits on a voucher (the opening template lists every product, samples included), the purge: (1) deletes all its ledger rows (`purgeSample` passes `ledgerBeforeDelete`); (2) calls a bulk product delete, where `productBeforeDelete` throws "Sản phẩm đang có trong phiếu kho" — but a bulk delete returns that in `errors` and does not throw, so (3) the product stays with its `stockQty` and no ledger rows, the posted voucher keeps lines with no rows behind them, `out.products` over-reports and the log says the data was deleted.
Why it matters: this is the one remaining path that removes ledger rows of a posted voucher and breaks "Σ qtyChange = stockQty" (spec "Không được xảy ra" bullets 2 and 3). The next movement on that product re-costs from an empty chain and resets its stock.
Fix: before deleting anything, refuse (like the orders check) when any inventory-voucher line names a sample product, listing the voucher codes; and check the `errors` of the bulk deletes instead of assuming success. `docs/deploy.md` §8 already puts `purge:sample` before the real import; say explicitly that it must run before any voucher is made.
Test to add (`tests/int/sample.int.spec.ts`): a sample product on a posted NM → `runPurge` refuses, ledger rows and product untouched.

**I3. Lãi gộp revenue is computed from the order lines as they are now, so figures of closed months can change, and a removed line turns its revenue into 0.**
`web/src/lib/inventory/reportData.ts:137-164` (`price` map from `orders_lines`, `unit` at :162).
COGS comes from immutable ledger rows guarded by the month lock; revenue does not. Staff can still edit `unitPrice`, remove a line or change its product on an order confirmed in a locked month. Effects: a price correction rewrites that month's revenue; removing a line makes the old `sale` row's revenue 0 (month A shows −COGS) and the new `cancel_restore` row's revenue 0 (month B shows +COGS) — the T9 deferred minor at `reportData.ts:162`. The accountant has filed month A from a download that no longer matches, and the lock she set did not prevent it.
Why it matters: the spec's purpose for the lock is "Khóa sổ tháng để chốt số"; a reasonable accountant expects every figure of a locked month to stay put.
Fix (preferred): snapshot the sale's ex-VAT unit revenue on the `sale` / `cancel_restore` / `customer_return` ledger row when it is written (one numeric column, filled in `orderAfterChange` and for KT from the order line), and have `loadSaleLines` read it. Smaller alternative: in `orderBeforeChange`, refuse changes to `unitPrice`, `vatRate` and line removal once the order has ledger rows on or before `lockedThrough`, and show a warning line in lãi gộp for sale rows without a matching order line.
Check: `tests/int/inventoryReports.int.spec.ts` — confirm an order, read `loadSaleLines` for that day, edit the line's `unitPrice`, read again: the first read's revenue must still be what the report shows.

**I4. Lãi gộp and the dashboard card show profit with missing cost and give no warning.**
`web/src/app/(frontend)/nhanh/bao-cao/page.tsx:162-165` (the `lai-gop` branch never sets `warning`), `web/src/lib/admin/dashboard.ts:97`, `loadSaleLines` does not select `cost_missing`.
After the migration every existing product is `costMissing` with average 0. Until the DK voucher is posted, each sale has COGS 0, so lãi gộp equals revenue. A DK posted "now" does not re-cost the earlier sales of the month, so that month stays overstated permanently. The NXT and thẻ kho tabs warn; the report that is actually distorted, and the dashboard's "Lãi gộp tháng này", do not. The spec asks for the warning on reports ("Báo cáo có dòng cảnh báo khi còn sản phẩm chưa có giá vốn đầu kỳ").
Fix: have `loadSaleLines` return the count (and SKUs) of sale rows in the period with `cost_missing = true`, show "Có {n} dòng bán chưa có giá vốn (giá vốn tính 0): …" on the tab and in the Excel file, and add a short note under the dashboard card when the count is not 0.

**I5. The "chưa có giá vốn đầu kỳ" warning drops a product as soon as one priced purchase lands on it, although its old units are still valued at 0.**
`web/src/lib/inventory/reportData.ts:95-104` (rule from the T8 pre-review ruling: only the product's last live row is looked at).
Confirmed on the pure chain: legacy stock 10 at cost 0, then NM 5 @ 100 → 15 units worth 500, average 33.33; the next sale books COGS 33.33 per unit. The last row is the purchase (`cost_missing = false`, value ≠ 0), so the product leaves the warning list while its cost is two thirds too low. The spec's own risk list relies on this warning for the transition ("báo cáo nhắc tên các mã còn thiếu"). It bites exactly the products left out of the DK file and any purchase posted before the DK.
Fix: flag a product when, walking its live rows up to the period end, the latest "cost reset" event is an inflow at unknown cost: set the flag on a row with `cost_missing` and `qty_change > 0` (legacy `manual_adjust`, opening at 0); clear it on an `opening` row with `unit_cost > 0` or when `qty_after <= 0`. The preorder case the ruling protected (a sale from zero settled by a purchase) stays unlisted because a cost-missing outflow never sets the flag. Add both cases to `inventoryReports.int.spec.ts`.

**I6. The order's stock-issue slip cannot be reached from the UI.**
The page `/nhanh/in/don/[code]` exists and works (e2e), but nothing links to it: the only print link in `src` is `VoucherActions.tsx:92` for vouchers. The spec says "Từ đơn in được 'Phiếu xuất kho'" and the owner asked for printing from the admin. Staff would have to type the URL with the order code.
Fix: add an "In phiếu xuất kho" link (new tab) to `OrderStatusAction` for orders that are confirmed, shipping or completed (and cancelled, which prints with the ĐÃ HỦY mark).

**I7. The go-live step has never been run at real size: posting an opening voucher with about 1,100 lines.**
`web/src/lib/inventory/ledger.ts:129-156` (one `payload.create` per line, then `revalue` per product: previous row, chain, optional order costs, write, product update) — about 6 to 7 round trips per line, so roughly 7,000 queries inside one transaction, which also holds `FOR NO KEY UPDATE` on every product (a public checkout locks its products in `lockRowsBeforeWrite` and will wait behind it). Same region that is perhaps 10–20 s; `docs/deploy.md` does not say which region the Vercel functions run in (Supabase is Singapore), and no `maxDuration` is set. Separately, the draft must be opened in the Payload admin first (deploy step 5): an array field with 1,100 rows, each with a relationship field that loads its own label.
Why it matters: this is the first thing the accountant does after deploy; if it times out or the form cannot be used, the rollout stops.
Do before go-live (staging DB, production build, not in this worktree): create 1,100 products, upload an opening sheet with 1,100 priced rows to `POST /api/inventory-vouchers/import`, open `/admin/collections/inventory-vouchers/{id}` and time first render and one save, then time `POST /api/inventory-vouchers/{id}/post`.
If it is slow: split the import into drafts of at most 200 lines, and/or insert the rows of one voucher in a single statement and re-cost afterwards. Also state the function region in `deploy.md`.

**I8. Rollout traps around the opening voucher, and gaps in `docs/deploy.md`.**
(a) `web/src/migrations/20261219_163329_kho_gia_von.ts:132-136`: the reconciling row "Đối chiếu khi chuyển đổi" is a quantity difference dated `now()` (plan-mandated). A DK is a "set" voucher. If the accountant dates the DK before the migration day (natural for "tồn đầu kỳ": the 1st of the month), the chain is DK (sets 10) then the reconciling +10 → stock 20, on every product whose stock was not fully in the old ledger. Confirmed on the pure chain. The reconciling row stands for stock that existed before anything was tracked, so it belongs at the start of the product's chain (just before its earliest row, or the product's `created_at`), not at migration time; the running `qty_after` of old rows then also stops going negative on thẻ kho.
(b) The opening template is prefilled with today's stock, and `docs/deploy.md` does not say what `Ngày chứng từ` to use. Add: keep the DK dated on the day it is posted unless the quantities typed are the stock at the start of the earlier day; a backdated DK has every later row applied on top.
(c) Between `payload migrate` and the new deployment going live, the old code cannot write stock rows (`occurred_at` is NOT NULL with no default): confirming or cancelling an order fails with a 500 and rolls back. That is the safe direction, but the doc should tell staff not to process orders in that window and tell the operator to keep it short.
(d) `deploy.md` §8 (launch gate) has no numbered step for the opening voucher; after the real import every product has stock 0 and the site shows everything out of stock until the DK is posted. Add the step, and a short "Khóa sổ" how-to (Site settings → "Khóa sổ đến hết ngày") and a line on the 2027 row of the VAT table.
(e) Rehearse the migration on a copy of the production DB before go-live: `check:migrations` only proves the empty-database path, and the backfill has no automated test.

#### Minor (Nice to Have)

1. **Supplier return above the average can leave stock with a negative value.** `web/src/lib/inventory/valuation.ts:123-131`. Purchase 10 @ 100, 1 @ 1,000, sell 9, return the 1,000 unit: 1 unit left worth −636, average −636, and the next sale books COGS −636. Less extreme prices just distort the remaining average. This follows from spec footnote ¹ (return at the original price), which waits for the accountant; whatever she answers, add a guard: when a `purchase_return` would leave `qtyAfter > 0` with `valueAfter < 0`, keep the value at 0 and put the rest in `cogsAdjust`. Related label: `COGS_ADJUST_LABEL` "Điều chỉnh giá vốn tồn âm" is also used for these TL residuals.
2. **"Chép thành phiếu mới" dates the copy today.** `web/src/lib/inventory/vouchers.ts:219` (plan-mandated). Cancel-and-copy is the only way to correct a posted voucher; a correction of a typo normally keeps the document date. With today's date, sales between the two dates are costed without that stock and the purchase moves to another day (possibly another month and code series) unless the accountant notices. Suggest: keep the original `docDate` when it is not locked, else today.
3. **Order slip date and rounding.** `web/src/lib/inventory/printData.ts:246` prints `createdAt`; the stock left on `confirmedAt` (a web order created on the 30th and confirmed on the 1st prints a date in the other month than thẻ kho). `:237-239` rounds the unit cost first, so the slip total can differ from the ledger by a few đồng (3 units costing 1,000,000 print 999,999). Use `confirmedAt ?? createdAt`, and take the amount from the ledger value.
4. **Deleting a user account blanks "who" on accounting records.** `InventoryVouchers.ts:135,137`, `StockMovements.ts:42`, `AuditLogs.ts`: all FK `ON DELETE SET NULL`, `Users` has no delete guard. A posted voucher loses its poster when a staff account is removed (spec: "nhật ký ghi ai hủy", TT 99 Điều 28). Refuse deleting a user that posted/cancelled a voucher or wrote ledger rows, or store the name as text at posting time.
5. **Two rare lock cycles (one side gets a deadlock 500; a retry works).** (a) Deleting a never-confirmed order that a draft KT names (order `FOR UPDATE` → FK `SET NULL` on the voucher row) against posting that KT (voucher → order). (b) Saving a draft voucher (FK `KEY SHARE` on its products in line order) against a bulk product edit (`FOR UPDATE` ascending). Fix (a) by refusing to delete an order that any voucher names; (b) can wait.
6. **Hand-made KK/DK in the admin: nothing says the number is the counted/target figure.** `InventoryVouchers.ts:110` labels it "Số lượng" for every type; typing the difference ("thiếu 2" → 2) sets the stock to 2. Add a field description for KK/DK ("Kiểm kê: số đếm được, không phải số chênh"). Also show "In phiếu" on drafts (`VoucherActions.tsx:91`): the draft print already exists with the NHÁP mark and, for KK, the difference against live stock — the only preview before posting.
7. **Lãi gộp has no separate "Điều chỉnh giá vốn tồn âm" line** (plan Review Focus 2 says it has one). `reports.ts:214-249` folds `cogs_adjust` lines into the group's COGS: numerically right, but the accountant cannot see how much of COGS is adjustment. Add an "in which" line below the total.
8. **Stocktake print has one "Chênh lệch" column**; the spec lists "thừa, thiếu" (05-VT has two). `PrintSheet.tsx:78-82`.
9. **NXT/thẻ kho can show a negative "Nhập" or "Xuất" value** when a DK raises quantity but lowers value (or the reverse): `reports.ts:77-83` picks the column by the sign of the quantity. Totals still tie; cosmetic.
10. **Report queries will slow with history.** `reportData.ts:47-51,97-104` sort every row before the period (`DISTINCT ON`), and `ORDER BY occurred_at` in `ledger.ts:177,298` sorts the text alias. Add an index `(product_id, occurred_at, id)` and rename the alias when the table grows; fine at today's size.
11. **`avgCost` / `stockValue` have no server-side write guard.** `productStock.ts:9-14` stops `stockQty` only; a server-side `payload.update` with `overrideAccess` could still write the other two. No caller does. Extend the hook for symmetry.
12. **e2e, environment (pre-existing, 6 failures):** `scripts/e2e-prepare.ts` gallery/pc file names collide when worktrees share `web/media` (`effects-pdp.spec.ts:63,103`, `effects.spec.ts:245,360×2,407`). Put the test DB name in the file names and in the specs' patterns.
13. **e2e, caused by this branch:** `effects.spec.ts:45` (compare at 390px) fails in a full run because `kho.spec.ts:37,110` and `in-phieu.spec.ts:28,70` create **published** products without specs, which come first in `/search-index.json`. Create them as drafts (staff APIs and print pages do not need published), and make the compare test pick products that have spec rows (precedent 86ac172).
14. **e2e `in-phieu.spec.ts`:** the intermittent strict-mode failure at line 65 (two matches in the streamed prod build) needs a scoped locator; and lines 43-47 fall back to clicking "Ghi sổ" in the UI when the post endpoint fails, which would hide a broken endpoint — assert `post.ok()` instead.
15. **Missing tests for cross-task behaviour:** no automated run of the migration backfill on populated data; no purge test with vouchers; no single int test walking purchase → preorder sale → backdated purchase → order cancel → KT → XH → KK → cancel → copy → repost and then asserting product, NXT, thẻ kho, lãi gộp and dashboard agree (each pair is tested separately). The last one is the cheapest insurance against regressions in the fix wave.
16. **`docs/spec.md` lines 37 and 101** still place serial / tra bảo hành in đợt 2 (parked in the ledger).

---

### Triage of the ledger's deferred minors

Fix before merge (cheap, and each touches money, a user-visible glitch or consistency):

- T2 `orderStock.ts:54-55` — a line whose product is changed keeps the old product's VAT rate (Payload merges the saved `vatRate` back by row id; the comment says otherwise): re-snapshot when the product changed. → fix before merge.
- T2 `Orders.ts:83` `lines.vatRate` has no `validateVatRate` (it now feeds `exVat`) → fix before merge (one line).
- T4 `endpoints/vouchers.ts:18` ids above int4 → 500; reuse `/^\d{1,9}$/` as the print pages do (same class as base commit 87fb4a5) → fix before merge.
- T5 `VoucherActions.tsx:46` `setBusy(false)` before `done()`: a double click on "Chép" makes two drafts, on "Ghi sổ" shows "Phiếu đã ghi sổ" over a successful post → fix before merge (keep busy on success).
- T8 `reportData.ts:50,64,101` `cancelled = false` vs `IS NOT TRUE` elsewhere → fix before merge (three words; keeps NXT and lãi gộp on the same row set).
- T8 `reportSheets.ts:108` `'#,##0.##'` prints "110,000." in every thẻ kho file → fix before merge.
- T9 `reportData.ts:162` revenue 0 when the order line was removed → fix before merge as part of I3.
- T4 "posting a cancelled voucher answers 'Phiếu đã ghi sổ'" → fix with the wave if touched (say "Phiếu đã hủy"), otherwise can wait.

Can wait (no effect on stored numbers; test quality, duplication or cosmetics):

- T1 `valuation.ts:78` `need` accepts undefined/NaN → can wait (the boundary now parses with `num()` and `validate()`).
- T1 `costRow` mutates the order map → can wait.
- T1 test gaps (row id in the message, negative order entry, rule 4 partial fill, restore at order cost 0) → can wait; add rule 4 partial fill if the wave touches the file.
- T1 tautological conservation invariant → can wait.
- T2 duplicated rate lookup and id helpers → can wait.
- T2 `khoSchema.int.spec.ts:123` asserts only `.toThrow()` → can wait.
- T3 `ledger.ts:171-177` product ids read before the locks → can wait (the voucher row lock serializes).
- T3 `ledger.ts:177,298` `ORDER BY` on the text alias → can wait (fixed-width ISO sorts correctly; see Minor 10).
- T3 `lockProducts` duplicate; `productStockAfterChange` reads `doc.stockQty` after `afterRead`; `revalue` throws on NULL snapshot rows; test gaps; `purgeSample` reused by the e2e wipe → can wait.
- T4 `vouchers.int.spec.ts:106` numbering test serialized by one product; `:284` soldCount masked by the clamp → can wait.
- T4 `vouchers.ts:93-97,143` KT day guard uses the order's latest sale of any product → can wait (errs on the strict side).
- T4 `endpoints/vouchers.ts:24` every 404 reads "Không tìm thấy phiếu" → can wait.
- T4 `userOf` duplicate; third count in `deleteGuards` → can wait.
- T5 copy response without id → `/undefined`; empty `cancelReason` prints "Đã hủy: "; `aria-describedby`; dialog state on Esc → can wait.
- T5 `kho.spec` gaps → can wait.
- T6 counts like `1e20` → DB 500 → can wait (staff-only, nothing is half-imported).
- T6 `assertCovered` checks only the posted voucher's rows → can wait (within the ruling; document it).
- T6 round-trip test assertions; report wording → can wait.
- T7 `printData.ts:99-101` `.catch(() => null)` → can wait.
- T7 `PrintSheet` omits company address/MST when settings are empty → can wait (`check:launch` requires both).
- T7 cancelled order slip, money.spec pins, loose 404 regex, no unit tests for print branches → can wait (the regex goes with Minor 14).
- T7 hidden duplicate render outside `#main` (pre-existing) → can wait.
- T8 three report queries without one snapshot → can wait.
- T8 hard-coded "Cái"; stock-card date as text → can wait.
- T8 duplicated helpers; inline styles → can wait.
- T8 test gaps (VN midnight, stock-card Excel values, closing vs `stockQty`) → can wait.
- T9 `dashboard.int.spec.ts:85`; null `vat_rate` → 0 %; first line's rate for a multi-rate product → can wait.
- T9 duplicated types; category by name; `to_char` filter without index; NM without invoice number still listed → can wait.

---

### Declined to judge

- Whether 8 % applies to every product group the shop sells (NĐ 174/2025) — a legal fact from the research document, not re-verified here.
- Supplier returns valued at the original purchase price (spec footnote ¹) and customer returns at the order's sale cost (footnote ²) — spec decisions awaiting the accountant; only the negative-value corner is raised (Minor 1).
- A voucher dated today takes the posting time, so a purchase posted in the evening sits after that day's sales, and a stocktake posted after counting overwrites sales made in between — the spec states this timestamp rule explicitly.
- "Set" semantics of DK/KK (the voucher states the stock, sales since the template was downloaded are overwritten) — spec "Loại phiếu".
- All three accounts may move `lockedThrough` back, cancel vouchers and edit orders — spec keeps "cùng quyền".
- Invoice symbol/number/date cannot be added to a posted NM when the invoice arrives after the goods (needs cancel and copy) — spec: posted content is immutable.
- No field to type the invoice's actual VAT amount; bảng kê shows computed VAT, and NM without an invoice number is still listed — the spec defines the list as computed from NM/TL.
- Cancelling a purchase whose goods were already sold leaves negative stock, and a later backdated voucher can push an earlier-posted XH/TL below zero — spec allows negative stock; the T5 ruling accepted the second.
- Renaming a supplier, product or category changes the labels (and category grouping) of past, locked periods — the spec does not snapshot master data.
- Monthly-average method for the tax books — listed in the spec as an open question with a separate report if needed.
- English field labels in the "Sổ kho" admin list — outside the spec's fixed strings.
- `docs/hoi-ke-toan.html` (questionnaire for the accountant) — a document, not software behaviour.
- The hidden duplicate render outside `#main` on streamed pages and the shared media junction — pre-existing, outside this plan.

---

### Recommendations

1. Run one fix wave in this order: I1, I2 (data integrity), I3–I5 (report truth), I6, the "fix before merge" minors, the three e2e items (Minor 12–14), then docs (I8 b–d, Minor 16).
2. Decide I8 (a) explicitly: moving the reconciling row to the start of the chain is a one-line change in a migration that has not run on production yet; after go-live it can no longer be changed cheaply.
3. Treat I7 and I8 (e) as go-live gates rather than merge gates: they need a staging database and a production build, which this worktree must not run.
4. Add the end-to-end sequence test (Minor 15) before the fix wave, so the wave is checked against it.
5. When the accountant answers the questionnaire, revisit Minor 1 and Minor 2 together: both are one-branch changes.

### Assessment

**Ready to merge?** With fixes

**Reasoning:** The ledger core, locking, immutability and month lock are sound and no Critical defect was found, but two paths still corrupt stock or the ledger without warning (I1 order line edit after a customer return, I2 sample purge over vouchers), the gross-profit report can mislead or change after a month is locked (I3–I5), and the go-live step has not been tried at real size (I7, I8). All are contained fixes; none needs a redesign.
