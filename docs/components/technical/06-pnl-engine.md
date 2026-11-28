# Component 6: P&L Engine — Technical (this build)

> Layer: React/Vite/Supabase implementation. Contract → [../06-pnl-engine.md](../06-pnl-engine.md)

## Stack

- Pure TypeScript compute in `src/lib/pnl/*` + `src/lib/performance.ts`; no DB
  reads inside the math (all money/quantity values are `BigNumber.js`).
- React hooks (`src/hooks/*`) wire the pure functions to context-provided data
  and memoize on `[transactions, rates, holdings, prices, snapshots]`.
- Supabase (Postgres) is the only data source — reached via `src/lib/queries/pnl.ts`.
- Nothing is computed server-side and nothing is stored; FIFO replays client-side
  on every change (fine at < 10k transactions).

## File map

### `src/lib/pnl/*` — the pure engine

| File | Role |
| --- | --- |
| `types.ts` | `CostLot` (incl. `inKindIncome`, the lot's origin), `ConsumedLot`, `RealizedPnLEntry`, `FIFOResult` (incl. `fiatOwedCostUsd`, the fiat-mode borrowed negative basis), `UnrealizedPnLResult`, `AssetPnL`, `PortfolioPnL`. `HoldingPnL` and `AssetPnL` carry `heldIncomeUsd` and `heldIncomeNative` (null exactly when `costBasisNative` is null). |
| `fifo.ts` | `isInKindIncomeTx(tx)` (interest/dividend with `related_asset_id == null`; every pushed lot sets `inKindIncome` from it, in normal and fiat mode alike) + `computeFIFOLots(txs, rates, opts?)` — oldest-first lot engine (buy/transfer/dividend/interest/cash_credit push, sell/fee consume, transfer_out/cash_debit P&L-neutral; fees capitalized). On settlement-stablecoin holdings cash legs book at the $1 peg. `opts.fiat` switches on **fiat mode** for currency holdings: transfer_out/cash_debit book realized = market − consumed cost, `tax` books −consumed cost, a standalone `fee` books −fee without consuming, and a dry disposal borrows at market (`fiatOwedCostUsd`), repaid by the next push (only the rate gap books, on the inflow tx). Also `computeTransferCostBasis()` for weighted-avg transfer cost (non-currency transfers only — the modal excludes fiat). |
| `currency.ts` | `getExchangeRateForDate` (binary search ≤ date, earliest-rate fallback), `normalizeToUsd`, `unitPriceToUsd`, `fromUsdOnDate` (display inverse), `convertOnDate`. |
| `heldIncome.ts` | `computeHeldIncome(lots, { hasNativeCost, fiat })` → `{ usd, native }`: Σ remaining `inKindIncome` lots' amount × `unitPriceUsd` ([held income](../GLOSSARY.md#held-income)); native = Σ amount × `unitPriceOriginal` (Σ amount on a fiat holding), null when `!hasNativeCost`. `computePositionGain(costBasisUsd, currentValueUsd, heldIncomeUsd)` → `{ paidCostUsd, gainUsd, returnOnPaidCostPct }` ([paid cost](../GLOSSARY.md#paid-cost), [gain](../GLOSSARY.md#gain), [return on paid cost](../GLOSSARY.md#return-on-paid-cost)); pct null when paid cost ≤ 0. |
| `unrealized.ts` | `computeUnrealizedPnL(lots, currentPriceUsd, balance)` → cost basis, current value, unrealized USD + %. |
| `realized.ts` | `buildRealizedByTx(txs, rates, currencyAssetIds?)` → `Map<txId, RealizedPnLEntry>` over full history; groups per `asset_id|platform_id` (same composite key as `usePnL`). Groups whose asset id is in `currencyAssetIds` run fiat mode (bare `Transaction`s don't carry `is_currency`), so fiat outflows get entries — the Transactions page's per-row realized annotations on conversions/withdrawals come from here. |
| `totals.ts` | `summarizePnLTotals({ totalCurrentValueUsd, totalInvestedUsd })` → **canonical money-weighted Total P&L dollars** = value − net invested. Dollars only — the % companion everywhere is `computeLifetimeMwrCumulativePct` (`lib/mwr.ts`); the peak-based pct and `peakInvestedUsd` input were removed 2026-08-28. |
| `portfolio.ts` | `computePortfolioPnL({ holdings, prices, transactions, rates, snapshots, currencyAssetIds? })` → the **pure P&L engine**: per-(asset,platform) FIFO (fiat mode for `is_currency` holdings — basis = Σ open lots − `fiatOwedCostUsd`, realized from the group's entries) → asset aggregation (also sums `heldIncomeUsd` / `heldIncomeNative` beside the cost bases, nulls together) → portfolio totals (value, unrealized, realized + income over full history, net invested). `currencyAssetIds` (from the asset catalog) covers sold-out currencies with no holdings row; holdings-derived ids are merged in regardless. Also emits per-asset `taxAccrualUsd` and portfolio `totalTaxAccrualUsd` (the additive after-tax overlay — see gotchas). The single source `usePnL` wraps — no other path re-derives portfolio P&L. |
| `daily.ts` | `computeDailyReturn(input)` + `dailyReturnPct(returnUsd, denomUsd)` — money-weighted day P&L; returns `null` pct when `denom ≤ 0`. Carries `denomUsd` so group rollups sum and call `dailyReturnPct` once. |
| `foreign-income.ts` | `computeForeignIncomeTry(...)` + `foreignDeclarableAssetIds(...)` — sums non-TRY, non-withheld dividend + interest in TRY by calendar year (the 22k declaration figure); independent of the FIFO/total path. |

### `src/lib/performance.ts` — cash-flow + time series

- `computeCurrentInvestedUsd(txs, rates)` → **net invested capital** (the
  `applyTxToInvested` convention: buy/fee +, sell/dividend/interest −, tax 0
  (a cost, never capital movement — and `externalCashFlowUsd` returns 0 for it,
  so XIRR/TWR absorb the charge as performance), transfers
  cancel, `cash_credit`/`cash_debit` cancel their paired trade). The subtrahend in
  Total P&L $ (`value − this`); fiat holdings' cost bases come from fiat-mode
  FIFO in `fifo.ts` since 0.12.0, not from here.
- `computePnLTimeSeries(snapshots, txs, rates)` → historical `{date, totalUsd,
  investedUsd, pnlUsd}` points (`snapshot.total_usd − cumulative invested`); the
  series the chart draws and the "now" anchor must reconcile with.
- Also houses `computeMonthlyReturns`, `subPeriodReturn` (the per-snapshot
  **money-weighted (XIRR) period return**, solved through the `lib/xirr.ts` leaf
  and shared by both consumers below), and `computeTWRSeries` (geometrically
  links `subPeriodReturn` over a window → the portfolio **time-weighted return**
  series; rebased to 0% at the window start, the chaining is what removes each
  period's external cash flows, value-weighting automatic from the snapshot
  total, `approximate` flag when a flow falls in a >1-day period). Plus
  YTD/all-time/CAGR, drawdown, and `computeCategoryAttribution` (Component 10
  territory, but consumes `AssetPnL`). Full TWR detail and the Dashboard wiring
  live in [technical/10-snapshots-performance.md](10-snapshots-performance.md)
  and [technical/07-dashboard.md](07-dashboard.md).

### `src/hooks/*` — wiring

| Hook | Role |
| --- | --- |
| `usePnL(holdings, prices)` | **Thin wrapper over `computePortfolioPnL`** (the pure engine): supplies transactions/rates/snapshots from context, memoizes, runs the reconciliation assert. Returns `PortfolioPnL` (incl. `totalIncomeUsd` and full-history realized — sold-out positions have no holdings row) **plus `transactions`, `rates`** (so callers don't refetch). Realized + income are computed inside the engine over full history. |
| `useCostBasis(assetId, platformId)` | Open FIFO lots + total/avg cost for one holding (asset detail views). |
| `useRealizedPnL()` | `buildRealizedByTx` over full history (with `useCurrencyAssetIds()` so fiat groups run fiat mode) → `Map<txId, RealizedPnLEntry>` for the Transactions page (join by `tx.id`). |
| `useCurrencyAssetIds()` | `is_currency` asset-id set from `AssetsContext`; feeds `usePnL` and `useRealizedPnL`. |
| `usePnLSummary()` | Current-day surface for Dashboard hero + Portfolio summary: feeds `usePnL` totals into `summarizePnLTotals`, adds TRY conversion. The single shared headline dollars (no pct — the peak-based `totalPnlPct` field was removed 2026-08-28). Also surfaces `totalTaxAccrualUsd` and the after-tax totals `totalPnlAfterTaxUsd`/`Try` (= `totalPnlUsd − totalTaxAccrualUsd`) for the net headlines. |

Data arrives via `TransactionDataContext` (transactions + rates), `useSnapshots`,
`useHoldings`, `usePrices` — never per-call-site fetches.

The engine is covered by **Vitest** (`src/lib/pnl/*.test.ts`,
`src/lib/portfolio/daily.test.ts`); the
worked numeric cases live in `docs/pnl-test-cases.md` (`npm test`).

### `src/lib/queries/pnl.ts` — data access

- `fetchTransactionsForPnL(assetId, platformId)` — one holding, date ASC.
- `fetchTransactionsForAllAssets(userId)` — all txs, ordered asset → platform →
  date (hook does the grouping).
- `fetchAllExchangeRates()` — whole rate table (one row per day), date ASC, cached
  in memory for binary search.

**Row limit — page every unbounded read.** The Supabase API returns at most
1,000 rows per request (`max_rows`, `supabase/config.toml` and hosted) and drops
the rest without an error; one truncated transaction read once showed a fake
+26k USD gain. All three reads above go through `fetchAllPages`
(`src/lib/queries/fetchAllPages.ts`, re-exporting
`supabase/functions/_shared/fetch-all-pages.ts` so edge functions share it): it
requests `.range()` pages of 1,000, appends the row's unique key (`id`, or the
primary key such as `date, source` for `exchange_rates`) as the last ascending
order so pages never overlap or skip, and throws on any page error instead of
returning a partial list. Any new read that can pass 1,000 rows must use it.

## Notes & gotchas

- **BigNumber everywhere; `.toNumber()` only at the UI boundary.** The engine and
  `applyTxToInvested` stay in `BigNumber`; hooks convert at the very edge
  (`usePnLSummary`, the chart series). Don't introduce float math mid-pipeline.
- **This is the SINGLE P&L engine.** The headline must stay `value − net invested`
  (`summarizePnLTotals`). Do **not** reintroduce a FIFO `unrealized + realized`
  total — it makes the live "now" point disagree with the snapshot-derived chart
  line whenever fiat FX is non-trivial. See
  [P&L Methodology](../pnl-methodology.md).
- **Fiat runs FIFO in fiat mode (0.12.0)** — the old net-deployed basis
  (`computeCurrentInvestedUsd(..., {treatIncomeAsCapital})`) is gone; the
  option was removed from `applyTxToInvested`. Per fiat holding,
  `unrealized + realized` decomposes the former single figure exactly, so the
  usePnL reconciliation invariant is unchanged. `useCurrencyAssetIds()`
  (`src/hooks/useCurrencyAssetIds.ts`) supplies the `is_currency` id set from
  `AssetsContext` to both `usePnL` and `useRealizedPnL`. Outside fiat mode,
  cash legs still only ever fire on settlement-stablecoin holdings
  (`SETTLEMENT_STABLECOIN_TICKERS`, `src/lib/constants/assets.ts`) and keep
  the peg convention. Tests: `cases.test.ts` C23, C24–C26, C27–C30.
- **Lot origin and held income (view-only).** Each lot records whether it was
  an [in-kind income lot](../GLOSSARY.md#in-kind-income-lot) (`inKindIncome`);
  `computePortfolioPnL` totals the remaining ones per holding via
  `computeHeldIncome` and emits it as `heldIncomeUsd` / `heldIncomeNative`. The
  Portfolio row, Asset Detail and Top movers subtract it from cost basis via
  `computePositionGain` to show [paid cost](../GLOSSARY.md#paid-cost) and
  [gain](../GLOSSARY.md#gain). No engine total moves: unrealized, realized,
  income, net invested, tax accrual and the reconciliation invariant are
  unchanged, and consumption/realized logic ignores origin. **Limitations:**
  origin does not travel through a transfer (the destination `transfer_in` lot
  is ordinary principal); in fiat mode, when an income receipt repays owed
  (borrowed) units, only the pushed remainder is an in-kind lot. Tests:
  `cases.test.ts` C31–C36.
- **FIFO is keyed per (asset, platform)**, then aggregated to asset — lots only
  match within a holding. Pass the **full unfiltered** tx set: matching a sell
  against the oldest open lots needs complete prior history, so running over a
  filtered (e.g. Transactions-page) view yields wrong cost bases. The aggregated
  `AssetPnL` omits `lots` (they're per-platform; use `useCostBasis`).
- **`nativePnl` / `costBasisNative` are present only when single-currency.** A
  mixed-currency holding (e.g. a USD `transfer_in` into a TRY-traded asset) drops
  to `null` — UI falls back to the USD figure.
- **Current value comes from the snapshot, not FIFO.** `usePnL` reads
  per-(ticker, platform) `price_usd` from the latest snapshot × **live** balance
  (quantity changes show immediately; prices stay snapshot-consistent), falling
  back to the live price for holdings not yet in the latest snapshot. Cost basis
  stays a pure function of `transactions` (no second source to drift against).
- **Rate lookup degrades, never errors.** Missing rate for a date → earliest
  known rate (bulk import also backfills via `ensureHistoricalRate`); a hard miss
  warns and returns the amount as-is.
- **After-tax overlay is additive, not subtracted from gross.** For an asset with
  an `at_source_tax_rate`, `computePortfolioPnL` computes `taxAccrualUsd` = rate ×
  the *positive native gain* (held + realized) and sums it into
  `totalTaxAccrualUsd`. The native (TRY) tax is converted to USD via the asset's
  **own `price_usd / price_try` ratio** (not the dated rate series). Gross
  unrealized/realized/total are untouched (the invariant still holds); after-tax
  Total P&L is `gross − totalTaxAccrualUsd`. **Limitation:** realized accrual is
  summed only over **held** positions — a fully sold-out position is not accrued.
- **Foreign-declarable income lives outside the total.** `src/lib/pnl/foreign-income.ts`
  (`computeForeignIncomeTry` + `foreignDeclarableAssetIds`) sums non-TRY,
  non-withheld dividend + interest in TRY by calendar year for the Turkish 22,000 TL
  declaration threshold — a reporting figure, not part of the money-weighted total.
