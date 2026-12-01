# Frontend, UX and code-quality review — 2026-11-16

Scope: frontend architecture, mobile UX, PWA, performance, tests, docs drift. The backend, security, data and
P&L correctness are covered in a separate review. Branch `codex/dashboard-product-review` at v0.24.1. Read-only:
no code was changed.

**How this was checked**
- `npm run build` passes. `npm test` passes: 45 files, 634 tests, 1 expected fail. `npm run lint` **fails** with 24 errors.
- The local Supabase stack would not start in this sandbox, so the authenticated pages ran against the Vite dev
  server with a fixture-mocked Supabase (Playwright request routing, 390x844, one context, now closed). The
  mock had 4 platforms, 7 assets and 9 transactions. Prices and P&L figures in the screenshots are fixture
  artefacts, so ignore them. Layout, states and formatting are real.
- Screenshots are in `docs/reviews/screens/`.

---

## High

### H1. A deploy turns the open PWA into a blank white screen
- **Where:** `src/App.tsx:12-22` lazy-loads 11 routes. The app has no error boundary and no `vite:preloadError`
  handler (grep finds none). `vercel.json:2-4` rewrites every path, including missing `/assets/*.js`, to `index.html`.
- **Problem:** An Android PWA stays alive in the background for days. After a deploy, the old hashed chunks are
  gone, so the first tap on a route that hasn't loaded yet (Budget, Vehicle, Asset detail…) fails to import.
  React then unmounts the whole tree. I reproduced this by 404-ing `BudgetPage` and tapping it from More: the
  body text length was 0 and the nav was gone too (`screens/16-stale-chunk-after-deploy.png`). In standalone
  mode there is no reload button, so the only way out is to kill the app.
- **Fix:**
  - Add `window.addEventListener("vite:preloadError", …)` that reloads once, guarded by a sessionStorage flag.
  - Wrap `<Routes>` (or each `Lazy`) in an error boundary with a "Reload" button.
  - Exclude `/assets/` from the SPA rewrite so a missing chunk returns a real 404 instead of HTML.
- **Effort:** S

### H2. A failed fetch looks like a zero or empty portfolio
- **Where:**
  - `HoldingsContext.tsx:47`, `TransactionDataContext.tsx:52` and `SnapshotsContext.tsx` store `error`, but no page reads it.
  - `PricesContext.tsx:75-77` only logs.
  - `DashboardPage.tsx:100-103` shows the welcome state whenever the latest snapshot has no breakdown.
- **Problem:** With `holdings` and `transactions` returning 500, Portfolio shows **₺0,00 total, ₺0,00 P&L,
  "0 held assets", "No assets match your filters."** (`screens/14-portfolio-fetch-error.png`). The Dashboard
  shows **"Welcome to your portfolio! Add your first platform"** to a user with 7 holdings whenever snapshots
  fail to load or the latest one has no breakdown. I reproduced this with a null breakdown. On flaky mobile
  data this is the scariest possible failure for a money app, and it is indistinguishable from data loss.
- **Fix:**
  - Add one shared `<LoadError onRetry>` card.
  - Render it on Dashboard, Portfolio and Transactions when any of their source contexts has `error`.
  - Base the welcome state on `assets` or `holdings` being empty, not on the snapshot.
  - Keep the last good data on refetch errors.
- **Effort:** M

### H3. Every price tick re-downloads the full snapshot history
- **Where:**
  - `SnapshotsContext.tsx:198-214`: after each price-driven upsert of today's snapshot it calls `load()`.
  - `lib/queries/snapshots.ts:14-22`: `load()` runs `select("*")` over all days, including the `breakdown` JSON.
- **Problem:** Prices are re-read every 10 s and re-triggered every 30 s (`config.ts:112-115`). Crypto moves 24/7,
  so today's total changes on most ticks. Each change refetches the whole history.
  - In the review seed, a breakdown is about **5.5 KB/day**, so 457 days is about **2.5 MB raw** per refetch.
  - Each refetch replaces the `snapshots` array, which reruns the dashboard, hero and portfolio memo chains.
  - Cost: mobile data, battery, and jank while the app is open.
  - Side note for the data reviewer: this query has no `.range()`. Local `max_rows = 1000`
    (`supabase/config.toml:18`), and the hosted default is the same, so ascending order will start dropping
    the **newest** days after about 2.7 years.
- **Fix:**
  - After `persistSnapshot`, merge the returned row into state instead of calling `load()`.
  - Fetch history as `snapshot_date,total_usd,total_try`. Load `breakdown` only for latest and previous, and
    lazily per asset on Asset detail (`lib/portfolio/assetHistory.ts:37`).
- **Effort:** M

---

## Medium

### M1. The "Add transaction" price prefill is broken for BTC, ETH, gold tokens and stablecoins
- **Where:** `AddTransactionModal.tsx:489` reads `prices[selectedAsset.ticker]`. The map is keyed by `price_id`
  (`lib/queries/prices.ts:13-16`), and BTC's is `BTC-USD`.
- **Problem:** VOO prefilled 612.4. BTC left Unit Price empty even though the cache had 96,250
  (`screens/04-add-tx-btc.png`). This is the only one of 7 `price_id ?? ticker` lookups that got it wrong.
- **Doc conflict:** `docs/components/04-transaction-system.md:68-72` says the price currency follows the
  asset's native currency. The prefill forces USD (`:491-493`). Once the key is fixed, THYAO (native TRY) would
  get a USD price.
- **Fix:**
  - Add a `priceKey(asset)` helper and use it at all 7 sites.
  - Convert the cached USD price to the native currency, or prefill only when the native currency is USD.
  - Add a unit test for this.
- **Effort:** S

### M2. The Asset detail "Total P&L" tile clips at phone width
- **Where:** `AssetPositionSummary.tsx:95-101`. The amount (`text-xl`) and `(23.40%)` sit on one line inside
  a half-width card with `overflow-hidden`.
- **Problem:** With a 7-digit ₺ figure, the % is cut off at the right edge (`screens/07-asset-detail.png`).
  Real balances will be larger than the fixture's.
- **Fix:** Put the % on its own line under the amount (as the dashboard does), or let the line wrap.
- **Effort:** S

### M3. About 1 MB of JS loads before the dashboard can paint
- **Problem:** The entry chunk is **545 kB min / 168 kB gz**. Together with its 43 modulepreloads, the
  startup JS is **1.0 MB raw / 325 kB gz**. The dashboard then lazy-loads the hero, which pulls in recharts
  (`CategoricalChart` 261 kB plus `CartesianChart` 57 kB raw). Main contributors to the entry chunk (sourcemap
  breakdown):
  - react-dom and react-router.
  - **react-day-picker, date-fns, cmdk and the Radix dialog stack**, which are there only because
    `AddTransactionModal` is always mounted (`AppLayout.tsx:82-86`).
  - `lib/constants/vehicle.ts` (42 KB source).
  - `LoginForm` and `SignupForm`, which are eager (`App.tsx:8-9`).
- **Fix:**
  - Mount the modal lazily, only after `modalState.isOpen` first becomes true.
  - Lazy-load `/login` and `/signup`.
  - That should take roughly 150–200 kB raw off the critical path.
- **Effort:** S–M

### M4. PWA: SVG-only icon, no cache headers, no offline shell
- **Icon:** `public/manifest.json:9-16` has a single SVG icon with `purpose: any`.
  - With no `maskable` PNG, Android shows it shrunk inside a white circle.
  - `apple-touch-icon` is an SVG (`index.html:10`), which iOS ignores.
  - `background_color` is white, so the splash flashes white in dark mode.
- **Caching:** `vercel.json` sets no `Cache-Control` for `/assets/*`. Vercel's default for static files is
  `max-age=0, must-revalidate`, so every cold start revalidates about 45 hashed files that can never change.
- **Offline:** There is no service worker. An offline launch shows Chrome's error page. The upside is that
  there is no stale-SW update problem beyond H1.
- **Fix:**
  - Add 192 and 512 PNG icons plus one `maskable` icon, and a PNG apple-touch-icon.
  - Add a `headers` rule: `/assets/(.*)` → `public, max-age=31536000, immutable`.
- **Effort:** S

### M5. PostHog autocapture runs on a money app, including in local dev
- **Where:** `lib/analytics.ts:7-13`. It calls `posthog.init` with defaults: autocapture is on, and session
  recording is controlled remotely. There is no `import.meta.env.PROD` gate and no `.catch`.
- **Problem:**
  - Autocapture sends the clicked element's text (`$el_text`), so tapping a holding row or a tile can ship
    balances to a third party.
  - The obfuscation toggle (eye icon) doesn't help, because it is off by default.
  - Local dev runs send events to the production project.
  - When a blocker stops the chunk, the import rejects unhandled (seen in the console).
  - This overlaps with the security review; flagging it here because it is client config.
- **Fix:** Set `mask_all_text: true` and `mask_all_element_attributes: true`, set
  `disable_session_recording: true` (or mask it), gate on `import.meta.env.PROD`, and add `.catch(() => {})`.
- **Effort:** S

### M6. AddTransactionModal is a 1,095-line component with chained effects and no tests
- **Where:** `AddTransactionModal.tsx:97-670`. It has 21 `useState` and 10 `useEffect` blocks that write state
  in response to other state: funding remap, platform follow, currency auto-fill, FIFO transfer price, price
  prefill and platform default (`:158-513`).
- **Problem:**
  - The order of these effects decides the outcome, and one change re-fires the others.
  - It is the most-used write surface, and it is where M1 lived unnoticed.
  - Vitest runs `environment: "node"` and includes only `*.test.ts` (`vitest.config.ts:13-14`), so none of this
    is tested.
  - Other large UI files: `DashboardHero.tsx` (897), `TransactionsSheetGrid.tsx` (827) and
    `useDashboardHero.ts` (594). Those are big, but they are structured.
- **Fix:** Move the derivations into a pure `transactionFormReducer` or `deriveDefaults(state, ctx)` in `lib/`,
  test it like the P&L cases, and keep the component as wiring.
- **Effort:** M–L

### M7. Lint is red and deploy doesn't gate on it
- **Where:** `npm run lint` reports 24 errors.
  - 19 are `react-refresh/only-export-components` in `contexts/*` and `ui/*`.
  - The rest are 3 hook-rule errors (`useDashboardHero.ts:224` calls `Date.now()` inside a memo,
    `useTransactionLog.ts:74` reads a ref during render) and a `useTransactions.ts:296` missing dep.
- **Problem:** The noise hides the real ones. `"deploy": "npm run build && vercel --prod"` (`package.json:14`)
  runs neither lint nor tests.
- **Fix:**
  - Turn off the refresh rule for `src/contexts/**` and `src/components/ui/**`.
  - Fix the 3 real errors, or annotate them with a reason.
  - Change deploy to `npm test && npm run lint && npm run build && vercel --prod`.
- **Effort:** S

---

## Low

- **L1. Frozen and live code are mixed.**
  - `lib/performance.ts` (762 lines) holds live P&L primitives (`applyTxToInvested`, `computeCurrentInvestedUsd`
    imported by `lib/pnl/portfolio.ts:6`, `lib/budget/monthly.ts:3` and `lib/mwr.ts:6`) next to
    Performance-page-only code (monthly returns, CAGR, drawdown, attribution).
  - The page-only code ships in the startup-preloaded `performance-*.js` chunk.
  - `components/performance/TimeRangeSelector` is used by the live `AssetHistoryChart.tsx:14`.
  - Someone honouring "frozen" could skip maintaining live code.
  - Fix: move the live parts to `lib/pnl/invested.ts` and `lib/returns/`, and the selector to `components/common/`. **S**
- **L2. Locale bypasses.** `IncomeLedger.tsx:33`, `ReconciliationSummary.tsx:45` and `ReconciliationHistory.tsx:12`
  hardcode `"en-US"` instead of `DISPLAY_LOCALE`. `ForeignIncomeCard.tsx:21` builds `₺${n.toLocaleString("tr-TR")}`
  by hand instead of using `formatCurrency`. **S**
- **L3. Two dashboard chips are 20 px tall.** The benchmark chip (`DashboardHero.tsx:642`) and the MWR hint chip
  are 193x20 and 101x20 on a phone. Every other target measured at least 32 px. Button and tab minimums are
  already enforced by `responsiveTargets.test.ts`, which is good. Give the chips `max-sm:min-h-8`. **S**

---

## Docs vs code drift (pages)

- `07-dashboard.md:241` says the welcome state shows "with no assets at all". The code keys it on the latest
  snapshot's breakdown (`DashboardPage.tsx:100`). See H2.
- `04-transaction-system.md:70-72` says the price currency follows the asset's native currency. The prefill
  forces USD. See M1.
- Everything else spot-checked matched: terms against GLOSSARY (Deposit/Withdrawal, Net invested,
  Total P&L/MWR/TWR via `constants/returns.ts`), and tr-TR ₺ grouping (`₺4.947.079,51`).

## What's solid

- No horizontal overflow on any of 11 routes at 390 px. The modal turns into a full-height sheet with a sticky
  footer, and touch-target minimums are locked in by a test.
- Number formatting is consistent: one `formatCurrency` path, tr-TR grouping for ₺, en-US for $ and the UI.
- Price polling is careful: it pauses when the tab is hidden, and value-equal re-reads keep the old object
  reference so the tables don't churn.
- The pure money logic is well covered (634 tests, worked P&L cases mirrored from the docs), and terms come
  from constants, not literals.
- Routes are code-split, charts are lazy, the frozen Performance page never loads, and the pre-paint theme
  script means no theme flash.

## Do next (top 5)

1. **H1:** `vite:preloadError` reload, an error boundary, and no SPA rewrite for `/assets/`. This is the
   cheapest fix for the worst failure.
2. **H2:** One shared load-error card on Dashboard, Portfolio and Transactions, and a welcome state based on assets.
3. **H3:** Stop refetching the full snapshot history on every price write, and slim the history select.
4. **M1 + M2:** The `priceKey()` helper with a prefill test, and the P&L tile wrap. Both are small, user-visible fixes.
5. **M4 + M5:** PNG/maskable icons, immutable asset caching, and PostHog masking with a prod-only gate.
