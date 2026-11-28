# Component 8: Portfolio Page — Technical (this build)

> Layer: React/Vite/Supabase implementation. Contract → [../08-portfolio-page.md](../08-portfolio-page.md)

## Stack

- React 19 + Vite + TypeScript; Tailwind 4 + shadcn/ui (`Table`, `ToggleGroup`,
  `Input`, `Select`, `Card`, `Button`).
- BigNumber.js for all money/quantity math (`bn`, `BN_ZERO`, `BN_HUNDRED` from
  `@/lib/config`); `.toNumber()` only at the render boundary.
- Data via React Context + hooks (no react-query). Snapshots/prices/holdings come
  through shared context-backed hooks; this page never fetches per-mount.
- Display state (`currency`, `obfuscated`) from `DisplayContext`; the
  record-transaction modal from `TransactionContext`.

## File map

- `src/pages/PortfolioPage.tsx` — page shell. Pulls everything from
  `usePortfolio`, renders summary bar → filters → table; threads `returnMode` +
  `dailyReturnAvailable` to the table and `returnMode`/`onReturnModeChange` to the
  filters. Its title block is the shared `PageHeading`
  (`src/components/common/PageHeading.tsx`, `hidden md:block`) — on a phone the
  app header is the only page title.
- `src/components/portfolio/PortfolioTable.tsx` — the 9-column `Table` (shown
  from `xl`, i.e. 1280px, where the 240px sidebar still leaves a container the
  table's ~992px fits) + the card list (`xl:hidden`, every width below it —
  between 640 and 1279 the table pushed Value / P&L / Alloc off the edge while
  the cards show every figure — `PortfolioRowCard` carries quantity @ cost/unit
  and allocation for exactly that reason). Swaps the return column header label
  (`GAIN_LABEL` ↔ `DAILY_RETURN_LABEL`, both from `lib/constants/returns`).
  Also holds `MobileGroupHeader`, which renders `useGroupFigures` on one line.
- `src/components/portfolio/PortfolioGroupHeader.tsx` — the group row as **real
  cells**: label (`colSpan={2}`), an empty `colSpan={3}` over
  Quantity/Bought/Price, the subtotal in Value, the return in the return column,
  an empty `colSpan={2}` over Alloc + the row action. Reads its figures from
  `src/hooks/useGroupFigures.ts` (value / return / "—" rule), which the card
  list shares so the two cannot drift. The hook picks
  `group.totalGainUsd` (total) vs `group.dailyReturnUsd` + `dailyReturnPct`
  (daily). Both modes stay **gross** — the after-tax treatment lives only in
  `PortfolioRow`.
- `src/components/portfolio/PortfolioRow.tsx` — exports **both** the desktop
  `PortfolioRow` and the mobile `PortfolioRowCard`. Both render
  `<InterestBadge assetId>` next to the ticker — **Component 16's** per-row
  "something of this is earning" cue, tinted by *status* (amber/red), never by
  `gainLossClass`; it renders `null` for an asset with no open position. In both
  layouts the badge is a **sibling** of the asset link, never a child — it is
  itself a popover trigger, and an anchor may not contain a control; the card
  therefore links twice to the same asset (the identity row, plus a
  `tabIndex={-1}` link over the rest so the whole block stays tappable). See
  [technical/16-interest.md](16-interest.md). Both read their figures from the
  file-local `rowFigures(asset, returnMode, dailyReturnAvailable, currency)` —
  whose `netPct` is the net-over-paid-cost ratio on a taxed row and **null** (no
  percent rendered) when that row's `paidCostUsd <= 0`; falling back to the
  gross `returnPct` there paired a net amount with a gross percent. Mirrors
  `AssetPositionSummary` exactly —
  one derivation for two widths, so the daily-return guard and the tax
  annotation cannot disagree between them. It picks
  `gainUsd`/`returnOnPaidCostPct` (total; [gain](../GLOSSARY.md#gain) over
  [paid cost](../GLOSSARY.md#paid-cost)) vs `dailyReturnUsd`/`dailyReturnPct`
  (daily). In **Total** mode, taxed rows (`asset.taxAccrualUsd > 0`) show
  `netUsd = returnUsd − taxAccrualUsd` as the headline (percent recomputed over
  `paidCostUsd`), with a muted `gross … · −… tax` annotation (desktop) / `· gross …`
  suffix (mobile). The Bought per-unit cost is `paidCostUsd / balance` (native:
  `paidCostNative / balance`). Shared `CurrentPrice` + `formatQuantity` helpers; asset cell links
  to `/assets/:assetId` (Component 12). The desktop row also renders nested fund
  children (chevron + recursive `nested` render — see the funds-nested-under-fiat
  entry below).
- `src/components/portfolio/PortfolioSummaryBar.tsx` — lifetime cards (value, P&L
  with unrealized/realized split, held count). `grid-cols-2 sm:grid-cols-3`: below
  `sm` the held-count card is `hidden` and its figure becomes a caption under P&L
  (`HELD_ASSETS_LABEL`), while the unrealized/realized and income captions are
  `hidden … sm:inline`. The MWR chip is a `HintPopover` (hover *and* tap).
  **No `returnMode` prop** — by
  construction unaffected by the toggle. The P&L **headline** is the gross
  `totalPnlUsd`; no after-tax figures here.
- `src/components/portfolio/PortfolioFilters.tsx` — search `Input`, the
  **Total | Daily** `ToggleGroup`, the group-by `ToggleGroup` (Platform/
  Category — `GroupBy = "platform" | "category"`; the tag grouping was removed
  2026-08-28, no `currency` axis), and
  the sort `Select` (`SORT_LABELS` inlined here).
- **Cash-equivalents-nested-under-fiat** (there is no separate currency-holdings card):
  - `nestCashEquivalentsUnderFiat(assets)` in `src/lib/portfolio/grouping.ts` lifts
    every nestable cash-equivalent — `isFiatNestable(a)` = `category === "fund"`
    OR `isStablecoin(a)` (a USD-pegged stablecoin USDT/USDC, from
    `src/lib/constants/assets.ts`) — out of the top level and attaches it to the
    matching fiat row as `children`: it buckets them by `assetNativeCurrency(a)`
    (funds → their fiat, stablecoins → USD), then for each `fiat` asset whose
    `ticker` matches a currency bucket pushes `{ ...a, children }`. Orphans (no
    matching fiat row) are re-appended as top-level rows so they never disappear.
    Returns the input unchanged when there are none.
  - `EnrichedAsset.children?: EnrichedAsset[]` (`src/hooks/usePortfolio.ts`) holds
    the nested cash-equivalents; `usePortfolio`'s `nestedAssets` memo calls
    `nestCashEquivalentsUnderFiat(enrichedAssets)` **only** when `groupBy !== "platform"`
    (`groupBy === "platform"` passes `enrichedAssets` through unchanged) — the
    nesting is a currency view that doesn't compose with the platform axis.
  - `PortfolioRow.tsx` renders children recursively: `const childRows =
    asset.children ?? []`, a `useState(hasChildren)` chevron (`ChevronDown`/
    `ChevronRight`, default-open), and after the parent's `TableRow` it maps
    `childRows` back through `<PortfolioRow … nested />`. The `nested` prop adds
    `pl-6` indentation (and a spacer where a leaf child has no chevron). The mobile
    `PortfolioRowCard` does **not** recurse into children (cards stay flat).
  - `rollupGroup` (same file) iterates `a.children ? [a, ...a.children] : [a]` so
    nested children are summed into the group's value/`totalGainUsd`/
    `totalTaxAccrualUsd`/daily totals — the header stays equal to the sum of every
    visible row. Per child the after-tax figure reuses the row's
    `gainUsd − taxAccrualUsd` (rendered in `PortfolioRow`, no new math).
- `src/hooks/usePortfolio.ts` — the engine (below).
- `src/lib/constants/portfolio.ts` — `RETURN_MODE_LABELS` (`{ total: "Total",
  daily: "Daily" }`), `TOTAL_VALUE_LABEL`, `HELD_ASSETS_LABEL`. The figure
  labels themselves (`TOTAL_PNL_LABEL`, `UNREALIZED_LABEL` (summary bar), `REALIZED_LABEL`,
  `DAILY_RETURN_LABEL`, `PAID_COST_LABEL`, `GAIN_LABEL`) live in `lib/constants/returns`.
- `src/lib/pnl/daily.ts` — pure `computeDailyReturn(input)` + `dailyReturnPct(return,
  denom)` guard; the daily-return math lives in the shared P&L layer, not on the page.

### `usePortfolio.ts` specifics

- Composes `useAssets` + `useHoldings` + `usePrices` + `useSnapshots` + `usePnL`.
  `transactions` and `rates` (destructured `rates: txRates` to avoid colliding
  with `usePrices().rates`) come from `usePnL`'s existing return — no extra fetch.
- `groupBy`, `sortBy` and `returnMode` are `usePersistedState` (localStorage keys
  `portfolio.groupBy` / `portfolio.sortBy` / `portfolio.returnMode`), the same
  helper the dashboard hero uses; `search` stays `useState` (per-visit).
  `ReturnMode = "total" | "daily"`.
- `snapshotLookups` (latest = `snapshots[len-1]`): per-ticker and per-(ticker,
  platform) `price_usd` maps + a snapshot-recorded `usd_try` fallback. Value =
  `bnBalance.times(snapshotPrice)`, falling back to the live price when the
  snapshot lacks the ticker.
- `dailyReturnLookups` (baseline via `pickBaselineSnapshot(snapshots, homeDayIso())` —
  the most recent snapshot dated **before today**, home-local; robust before today's
  snapshot is written and across gaps, not `snapshots[len-2]`): `available =
  !!prev?.breakdown?.by_asset` → drives `dailyReturnAvailable`. Reads the baseline
  snapshot's **frozen** `value_usd` per ticker (summed) and per (ticker, platform).
  Period capital: buckets `transactions` with `homeDayIso(new Date(tx.date)) > prevDate`
  (home-local day, not `date.slice(0,10)`) into per-asset and per-(asset, platform)
  maps, then `computeCurrentInvestedUsd(txs, txRates)` each.
- Per `EnrichedAsset`: `computeDailyReturn({ currentValueUsd, prevValueUsd,
  periodInvestedUsd })`; stores `dailyReturnUsd`, `dailyReturnPct: number | null`,
  `dailyDenomUsd`. When `!available` → `0 / null / 0`.
- `groupBy === "platform"` branch re-scopes per (ticker, platform): platform value
  from the per-(ticker, platform) snapshot entry × that holding's balance, prev
  value from the prev snapshot's per-(ticker, platform) entry, period capital from
  txs filtered to `platform_id` — same `computeDailyReturn` call.
- Group rollups (`AssetGroup`) sum `dailyReturnUsd` + `dailyDenomUsd` over the
  group's assets in the **same loop** that sums `totalGainUsd`, then
  `dailyReturnPct(Σreturn, Σdenom)` → `dailyReturnPct: number | null`. No tax
  rollup — group and portfolio aggregates stay gross.
- After-tax wiring (view-model only, no new money math — reuses the engine's
  `taxAccrualUsd`): `enrichAsset` copies `pnl?.taxAccrualUsd` to
  `EnrichedAsset.taxAccrualUsd`; `scopeAssetToPlatform` uses the matched
  `hp.taxAccrualUsd` (per-(asset, platform), **not** the spread asset-level value) so
  platform grouping doesn't double-count. Consumed only by `PortfolioRow` — the
  engine's portfolio-level `totalTaxAccrualUsd` is currently unrendered.
- Row figures (view-model only): `enrichAsset` calls `computePositionGain(pnl.costBasisUsd,
  pnl.currentValueUsd, pnl.heldIncomeUsd)` (`src/lib/pnl/heldIncome.ts`) and
  `EnrichedAsset` carries `paidCostUsd`, `paidCostNative` (`costBasisNative −
  heldIncomeNative`), `gainUsd`, `returnOnPaidCostPct: number | null`, plus
  `costBasisUsd` (kept for the Asset Detail history chart's now point);
  `unrealizedPnlUsd` / `unrealizedPnlPct` / `costBasisNative` are gone.
  `scopeAssetToPlatform` derives the same from the matched `HoldingPnL` and now
  scopes `paidCostNative` and `nativeCurrency` to that platform's own lots (the
  native per-unit cost used to be the asset-wide native cost ÷ the platform
  balance). `sortAssets("pnl")` sorts by `gainUsd`. The summary bar is
  unchanged: still the engine's Unrealized / Realized / Income split.
- Totals: `totalPnlUsd` via `summarizePnLTotals` (shared with the dashboard —
  money-weighted value − net invested). The headline % is `totalMwrPct`:
  lifetime cumulative money-weighted return via
  `computeLifetimeMwrCumulativePct` (`src/lib/mwr.ts`), which replaced the
  peak-based `totalPnlPct` display (2026-08-28).

### `daily.ts` signatures

```ts
function computeDailyReturn(input: {
  currentValueUsd: BigNumber
  prevValueUsd: BigNumber
  periodInvestedUsd: BigNumber
}): { dailyReturnUsd: BigNumber; denomUsd: BigNumber; dailyReturnPct: BigNumber | null }

function dailyReturnPct(returnUsd: BigNumber, denomUsd: BigNumber): BigNumber | null
//   denomUsd.lte(0) → null  (callers render "—")
```

Used at both asset and (asset, platform) granularity; group rollups reuse
`dailyReturnPct` on summed inputs. One formula, one guard — no duplication.

## Notes & gotchas

- **Render formatting / colors:** all return cells use `gainLossClass`,
  `formatSignedCurrency`, `formatSignedPercent` from `@/lib/prices` — canonical
  emerald-600 / red-500, ASCII minus, no sign at zero. Do not hand-roll.
- **Obfuscation:** wrap currency strings in `o(v) = obfuscate(v, obfuscated)`;
  **percent is never obfuscated** (intentional). Applies to value, return amount,
  and subtotals.
- **Divide-by-zero:** `dailyReturnPct` returns `null` when `denom ≤ 0` → percent
  renders "—" while the dollar amount still shows. Mirrors the existing
  `costBasisUsd.isZero()` / allocation guards.
- **Frozen-vs-live asymmetry:** latest snapshot → price × **live** balance (so a
  fresh tx updates Value instantly); previous snapshot → frozen `value_usd` (that
  *is* yesterday's close). Don't "fix" this into symmetry.
- **`usd_try` fallback** for the prev/latest snapshot comes from the snapshot's
  recorded rate, never the live rate — retro-converting old snapshots at today's
  rate would corrupt history.
- **Held filter:** rows are filtered to `totalBalance > 0`, and platform holdings
  to `balance > 0`, matching snapshot semantics so the platform view never renders
  empty positions and rollups match the dashboard.
- **Known limitation: sold-out-today positions.** A position fully exited during
  the period has no row (`totalBalance > 0` filter), so the visible daily-return
  rows can sum to slightly less than the dashboard hero's 1D delta on an exit day.
  Consistent with how lifetime return also omits sold-out positions.
- **Every money figure follows the display currency** via `useDisplayMoney`
  (`src/hooks/useDisplayMoney.ts`): the summary bar, the row return (incl. the
  gross/tax annotations), group subtotals and the daily return. The hook
  converts a USD-anchored number at today's `usd_try` with BigNumber and applies
  `obfuscate` — presentation only; nothing upstream of it changes. The two
  per-unit price columns deliberately bypass it (asset-native prices).
- **Asset drill-down:** the asset cell (desktop row and mobile card) links to
  the asset detail page `/assets/:assetId` (Component 12); the transactions
  edit route is reachable from there.
