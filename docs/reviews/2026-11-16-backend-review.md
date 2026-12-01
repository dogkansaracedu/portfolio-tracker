# Backend and data review: 2026-11-16

Scope: Supabase schema, RLS, edge functions, cron, price engine, snapshot jobs, P&L engine, and backend docs drift. The frontend and UX are covered in a separate review. The frozen Performance page is skipped.

Method: read-only code review of branch `codex/dashboard-product-review` (with the owner's uncommitted changes), plus `git log -p` over all refs. No prod queries and no deploys. `npm test` passes (634 tests, plus 1 expected fail, which is Case 21). `tsc` is clean. `npm run lint` reports 24 errors, all in frontend contexts/hooks and in `scripts/`, none in the backend.

"Verified" means the code path was traced by hand. Where a finding depends on prod state I couldn't read, the finding says so.

---

## Critical

### C1. Anyone with the public anon key can wipe snapshot history and read net-worth totals
`supabase/functions/backfill-snapshots/index.ts:203-262, 662-700` · `supabase/config.toml:380-381`

- **What's wrong.** `backfill-snapshots` relies only on `verify_jwt = true`. That check accepts the anon key, because the production key in `.env.production.local` is a legacy `eyJ…` JWT, and it ships in the Vercel bundle. The function never checks who the caller is. It builds a service-role client and reads every user's transactions.
- **Scenario.** A stranger POSTs `{"overwrite": true}` with the anon key. The function deletes every snapshot from the first transaction date to today. It then writes back only its target dates: daily for the last 30 days, weekly before that. Every daily close older than 30 days is permanently gone.
- **Data leak.** The response includes `sample` (three dated `total_usd`/`total_try` values) and `tickers_priced` (what the owner holds).
- **Cost.** Each run makes 30 to 90 seconds of Yahoo/TEFAS calls, so it is also free abuse of the price providers.
- **Same gap, smaller impact.** `resolve-tickers` (`index.ts:70-131`) has the same weakness. It upserts `price_cache` rows with the service role for any symbol the caller sends.
- **Fix.** In both functions, read the caller's JWT with `supabase.auth.getUser(token)` and reject anon or unknown users. Scope backfill to that user's rows only, or to the admin UUID. Accepting `X-Cron-Token` as an alternative is fine.
- **Effort.** S

---

## High

### H1. Saving a dividend or interest with "Paid by" fails after the rows are written
`src/hooks/useTransactions.ts:63-64`

- **What's wrong.** `addLens(parent.asset_id, parent.related_asset_id)` passes an **asset** id where a **platform** id belongs. `recalculateBalance` then upserts a `holdings` row whose `platform_id` is an asset UUID. That breaks the `holdings.platform_id → platforms(id)` foreign key, and the call throws.
- **Scenario.** The owner logs a foreign dividend paid by AAPL into USD cash. The transaction is saved, then the save shows an error, and `refresh()` / `bumpTxVersion()` are skipped. The owner retries and ends up with a duplicate dividend. That inflates income and the foreign-income reconciliation.
- **Fix.** Delete lines 63-65. The payer is a label, not a holding.
- **Effort.** S

### H2. The daily snapshot never detects stale prices
`supabase/functions/take-snapshots/index.ts:46-48` · `supabase/functions/_shared/valuation.ts:81-84`

- **What's wrong.** `take-snapshots` selects `ticker, price_usd, price_try` but not `updated_at`. In `valueHoldings`, `updatedAt` is therefore always `undefined`, so `stale` is always false. The 36-hour guard described in the code comment (lines 125-128) and in `technical/10` is dead code for the daily writer. The intraday writer does select `updated_at`, so only intraday applies the guard.
- **Scenario.** Yahoo 429s the Supabase IP for two days. The daily row, which is the permanent record and feeds the P&L "latest snapshot price", freezes the two-day-old prices as today's net worth.
- **Fix.** Add `updated_at` to the select on line 48.
- **Effort.** S

### H3. Manual-priced assets can't get a price, so snapshots skip (this confirms the intraday lead)
`supabase/migrations/20260520000000_init.sql:198-199` · `supabase/functions/fetch-prices/index.ts:262-265, 356-359` · `supabase/functions/take-intraday-snapshots/index.ts:86-96` · `src/components/assets/AssetForm.tsx:176-187`

- **No write path for manual prices.** `price_cache` is SELECT-only for users. `fetch-prices` refreshes only `yahoo`, `tefas` and the TCMB fiat/gold rows. `AssetForm` saves no price. So nothing in the app writes a price for a `price_source = 'manual'` asset.
- **Case 1: no `price_cache` row.** If a manual asset is held with no row, `valueHoldings` gives it a price of 0. Both the daily and the hourly writer then skip every run, for good.
- **Case 2: a row added by hand in SQL.** The row ages past 36 hours. From then on `take-intraday-snapshots` skips **the whole user's hour** every hour (lines 89-96), so the 1D chart goes empty. Meanwhile the daily writer keeps booking that old price, because of H2.
- **Visibility.** Both kinds of skip are silent (see M1).
- **Not checked.** I couldn't confirm whether prod currently holds a manual asset. Check with `select … from holdings join assets … where price_source = 'manual' and balance <> 0`.
- **Fix.**
  - Give manual prices a write path: an owner-only RPC, or an insert policy on `price_cache` limited to `source = 'manual'`.
  - Exempt `source = 'manual'` rows from `STALE_PRICE_MS` in `valuation.ts`. A typed value is never "stale" in the outage sense.
- **Effort.** M

### H4. Full-table reads stop silently at 1,000 rows
`src/lib/queries/pnl.ts:28-56` · `src/lib/queries/snapshots.ts:15-19` · `supabase/functions/backfill-snapshots/index.ts:258-262` · `supabase/config.toml` `[api] max_rows = 1000`

- **What's wrong.** `fetchTransactionsForAllAssets`, `fetchAllExchangeRates`, the snapshot list and the backfill transaction load have no `.range()` paging. PostgREST cuts each response at `max_rows`, which is 1,000 locally and by default on hosted projects, and it reports no error. `benchmarks.ts:9` already works around this cap, so it's known, but not handled here.
- **Scenario.** Every buy or sell with a cash leg is two rows. Once the book passes 1,000 transaction rows, the P&L engine and the backfill run on a truncated, asset-ordered subset. Some holdings lose their history, and FIFO, net invested and realized P&L all go wrong with no error. Exchange rates are read oldest-first, so when they pass 1,000 rows the **newest** rates are the ones dropped.
- **Not checked.** I couldn't read the prod row counts. Run `select count(*) from transactions` to see how close the book is.
- **Fix.** Add a small `fetchAll(query)` helper that pages with `.range()` until a short page comes back, and use it at all four sites.
- **Effort.** S-M

---

## Medium

### M1. Snapshot and price failures are invisible
`supabase/functions/take-snapshots/index.ts:125-136, 167-176` · `supabase/functions/take-intraday-snapshots/index.ts:89-96` · `supabase/functions/fetch-prices/index.ts:184, 211, 315, 404, 427-442`

- **What's wrong.**
  - Neither snapshot writer calls `console.*`. A skip is only listed in the response body, and the status is still 200.
  - That body goes back to `fetch-prices`' fire-and-forget `fetch`, which throws it away.
  - `fetch-prices` never checks the `{ error }` from its four `upsert` calls, and it counts failed writes as `updated`.
- **Scenario.** A skipped day (H2/H3) or a failed price write leaves no trace in the function logs, and the dashboard looks normal. `behavioral/10` says "a skip is never silent".
- **Fix.**
  - Call `console.error` on every skip and on every upsert error.
  - Return a non-2xx status on a skip.
  - Use `EdgeRuntime.waitUntil` for the chained call.
  - Add a cheap check, such as a dashboard banner when the latest `snapshots.snapshot_date` is older than yesterday.
- **Effort.** S

### M2. Anyone can hit three price endpoints with no throttle
`supabase/functions/fetch-benchmark-history/index.ts:45-60` · `supabase/functions/fetch-historical-rate/index.ts:66-113` · `supabase/functions/fetch-prices/index.ts:458-483`

- **What's wrong.** All three use `verify_jwt = false` and check no token.
  - `fetch-benchmark-history` pulls 10 years of SPY and QQQ from Yahoo and upserts about 5,000 rows on **every** call.
  - `fetch-historical-rate` makes up to 8 TCMB fetches per call.
  - `fetch-prices` has a 20-second guard, but the guard reads freshness before any write, so a burst of parallel calls all get through it.
- **What they can't do.** None of them can inject a price.
- **Scenario.** A script loops `fetch-benchmark-history`. Yahoo starts rate-limiting the shared egress IP (the docs already note Yahoo 429s by IP). Live prices go stale, and the snapshots skip or freeze (H2).
- **Fix.**
  - `fetch-benchmark-history`: require `X-Cron-Token`, and add that header to its cron in `20260607…sql:31-37`.
  - `fetch-prices` and `fetch-historical-rate`: accept either the cron token or a real user JWT checked with `auth.getUser`. The frontend always calls them while signed in, so this costs nothing.
- **Effort.** S

### M3. `fetch-historical-rate` can null out an existing day's gold rate
`supabase/functions/fetch-historical-rate/index.ts:123-138`

- **What's wrong.** The function upserts `gold_gram_try: null` whenever the nearest cached row (`hit`) has a different date from TCMB's publish date. That overwrites any existing row on the publish date.
- **Scenario.**
  - The app was open on Friday and Saturday, so `fetch-prices` wrote both rows, with gold.
  - The owner enters a TRY transaction dated Sunday.
  - `hit` is Saturday, but TCMB's walk-back lands on Friday.
  - Friday's row is upserted with `gold_gram_try = null`.
- **Fix.** Insert only when the row is missing (`ignoreDuplicates: true`), or leave the gold column out of the payload.
- **Effort.** S

### M4. Snapshots drop negative balances that the P&L engine counts
`supabase/functions/take-snapshots/index.ts:100-102` · `supabase/functions/take-intraday-snapshots/index.ts:70-72` · `src/lib/queries/snapshots.ts:89` vs `src/lib/queries/holdings.ts:27` and `src/lib/pnl/portfolio.ts:107-130`

- **What's wrong.** All three snapshot writers skip `balance <= 0`. The P&L engine values every non-zero holding, including negative cash. The fiat-mode FIFO comments say estimated Midas cash histories run negative, and IBKR margin would too.
- **Scenario.** USD cash on a platform is −$500. The snapshot total, and the daily return and charts built on it, overstate net worth by $500 compared with the P&L "current value".
- **Fix.** Include negative balances in the totals. Keep them out of the allocation percentages if needed.
- **Effort.** S

### M5. Adding, editing or deleting a transaction is several separate writes
`src/hooks/useTransactions.ts:55-86, 116-160, 251-262` · `src/lib/balance.ts:17-57`

- **What's wrong.** These steps run as separate client calls: parent insert, rate fetch, cash-leg insert, then one balance recalc per lens. `holdings.balance` is a stored copy that the server snapshots trust.
- **Scenario.** The network drops after the parent insert. The buy exists with no cash leg and with a stale `holdings.balance`. Net invested, cash and the next snapshot are wrong until the next transaction touches that pair.
- **Fix.** Move the add/edit/delete flow into one plpgsql RPC that inserts the parent and child and recomputes the balances in a single transaction. `bulk_insert_transactions` is already that pattern.
- **Effort.** M

### M6. No stock split or corporate action support
`supabase/migrations/20260520000000_init.sql:11-21` (transaction enum, plus `tax`) · `src/lib/pnl/fifo.ts:109-324`

- **What's wrong.** There is no `split` transaction type. A buy with a 0 price is the only workaround, and FIFO then matches sells against the old full-cost lots first.
- **Scenario.** A held US stock splits 10:1. Yahoo's price drops 10×, but the balance and lots stay at the old share count. Value and unrealized P&L drop about 90% until the owner fixes it by hand.
- **Fix.** Add a `split` type with a ratio that rescales the open lots and the balance.
- **Effort.** M

### M7. The GitHub repo is public
`gh repo view` → `"visibility": "PUBLIC"`

- **Checked and clean.**
  - No keys or tokens anywhere in history: no `eyJ…`, `sb_secret`, or service-role values.
  - `.env*`, `data-backup/` and `scripts/` were never committed. `data-backup/` is gitignored.
  - The committed screenshots come from the `seed-review` fixture, not real data.
- **What it does expose.**
  - The owner's email and admin UUID (`20260610000000_global_asset_catalog.sql:2,26`, `supabase/seed.sql:7`).
  - The platform list.
  - The exact unauthenticated function surface behind C1 and M2.
- **Watch out.**
  - `.mcp.json` (untracked) holds the project ref.
  - The `scripts/data/` ignore line is an uncommitted `.gitignore` change. Commit it before running `git add scripts/`, because `scripts/data/fuel-backfill.sql` holds real vehicle data.
- **Fix.** Run `gh repo edit --visibility private`, unless being public is intended.
- **Effort.** S

### M8. The daily cron no longer refreshes prices first, and the docs say it does
`supabase/migrations/20260606000000_reschedule_snapshot_cron_local_eod.sql:19-33`

- **What changed.** The 06-06 reschedule changed the time to 20:55 UTC, which is right (23:55 Istanbul). It also pointed the job back at `/take-snapshots` with body `{}`. That silently undid the 06-02 change, which ran `fetch-prices` with `force` and `snapshot` first.
- **Why it mostly works.** In practice the EOD row uses the 20:00 UTC hourly refresh, so prices are at most about 55 minutes old.
- **When it breaks.** If the hourly job fails, nothing refreshes prices before the snapshot, and H2 means nothing notices.
- **Docs.** `technical/10-snapshots-performance.md:77-81` still describes the 06-02 setup at 23:55 UTC.
- **Fix.** Point the job at `fetch-prices` with `{"force":true,"snapshot":true}` at `55 20 * * *` in a new migration, or update the docs.
- **Effort.** S

---

## Low

### L1. Docs and code have drifted in the backend area
All verified against the code.

- **`05-price-engine.md`, "Manual price entry"** (UI contract and acceptance): says the user enters the price and it is stored. No code path does this (see H3).
- **`05-price-engine.md`, "NOT a background schedule … the only scheduled price fetch"**: an hourly cron force-refreshes every price around the clock (`20260615000100…sql`).
- **`technical/10-snapshots-performance.md:71`**: says take-snapshots applies the 36-hour stale rule. It doesn't (H2).
- **`technical/10-snapshots-performance.md:77-81`**: the daily cron description is out of date (M8).
- **`10-snapshots-performance.md:63`**: says "the automatic writer logs". It doesn't (M1).
- **`supabase/config.toml:377-381`**: the comment says backfill needs "No JWT", but the setting is `verify_jwt = true`. Neither one is an auth check (C1).

Fix: sync these as part of the fixes above. Effort: S.

### L2. Every new database function is executable by `anon` by default
`supabase/migrations/20260520000000_init.sql:154, 158`

- **What's wrong.** `GRANT ALL ON ALL FUNCTIONS … TO anon` plus `ALTER DEFAULT PRIVILEGES … ON FUNCTIONS TO anon` give `anon` an explicit EXECUTE grant. The later `REVOKE … FROM PUBLIC` lines don't remove it.
- **Today.** `seed_user_data` and `bulk_insert_transactions` are callable by `anon`. Their `auth.uid()` guards make that harmless.
- **Risk.** The next `SECURITY DEFINER` helper will be open to `anon` unless someone remembers to revoke it.
- **Fix.** Run `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon`, and revoke `anon` on the two existing functions.
- **Effort.** S

### L3. Provider fetches have no timeout
`supabase/functions/_shared/yahoo.ts:99`, `_shared/tefas.ts:84,148`, `fetch-prices/index.ts:151`, `fetch-historical-rate/index.ts:41`

- **What's wrong.** These `fetch` calls have no `signal`.
- **Scenario.** One hung Yahoo symbol holds the hourly run until the platform kills it. The chained intraday or daily snapshot then never fires.
- **Fix.** Add `signal: AbortSignal.timeout(10_000)` to each call.
- **Effort.** S

### L4. The admin UUID is hardcoded in RLS, and a delete runs on every local reset
`supabase/migrations/20260610000000_global_asset_catalog.sql:10-12, 24-35`

- **What's wrong.** A fresh local `db reset` creates the dev user with a new UUID, so that user can't write any assets. The one-off `DELETE … where user_id <> …` also re-runs on every reset.
- **Fix.** Move the admin check into a small `is_admin()` function backed by a table or the allowlist.
- **Effort.** S

---

## What's solid
- **RLS.** It's on for all 24 tables. Per-user tables have owner policies on all four verbs. Shared tables (`price_cache`, `exchange_rates`, `benchmark_prices`, `manual_prices`, `campaigns`) are SELECT-only for users. Signups go through an allowlist trigger.
- **Secrets.** The cron token and functions URL live in Vault, not in migrations. No keys, `.env` files or backups were ever committed. Campaign ingest and research need their own tokens.
- **Money types.** Money is `numeric` everywhere in the database and `BigNumber` in the engine. Balances are written as strings, so there is no float rounding.
- **P&L engine.** It's a pure function with 634 passing tests that mirror `docs/pnl-test-cases.md`. The known standalone-fee double count is pinned as an `it.fails` tripwire. FX lookup falls back to the earliest rate instead of treating TRY as USD.
- **Snapshot guards.** Writers skip a day instead of booking an unpriced holding. Backfill protects the dates it skipped from its overwrite delete. Campaign runs are written as `failed` first and flipped to `success` only when complete.

## Do next
1. **C1.** Make `backfill-snapshots` and `resolve-tickers` check the caller with `auth.getUser` and stay inside that user's rows. Then make the repo private (M7).
2. **H2 + M1.** Add `updated_at` to the take-snapshots select, log every skip and upsert error, and add a "latest snapshot is older than yesterday" check.
3. **H1.** Delete the `related_asset_id` lens in `useTransactions.ts:63-65`.
4. **H3.** Give manual prices a write path and exempt them from the 36-hour stale rule.
5. **H4.** Add a paging `fetchAll` helper for transactions, exchange rates, snapshots and the backfill load.
