# Component 16: Interest Positions — Technical (this build)

> Layer: React/Vite/Supabase implementation. Contract → [../16-interest.md](../16-interest.md)
>
> **Status: built and shipped** (v0.7.0; automatic monthly booking added later).
> Every path below is a real pointer.

## Stack

- **Supabase Postgres** — one per-user table (`interest_positions`) with the
  standard four `auth.uid() = user_id` RLS policies. Positions are hand-entered
  from the client.
- **Automatic booking (once a month, calculated daily)** — pg_cron job
  `daily-interest-booking` (21:10 UTC = 00:10 Europe/Istanbul, daily so a missed
  run catches up) → Edge Function `book-daily-interest` (cron token only) →
  pure planner `supabase/functions/_shared/interest-accrual.ts` →
  service-role-only RPC `book_daily_interest` (atomic write). The "daily" in
  the job, function and RPC names predates the monthly rule; they were kept.
- Frontend: a React context provider (repo convention — shared server data never
  fetch-on-mount per call site), shadcn/ui `Dialog` / `AlertDialog` / `Select` /
  `Card` / `Tooltip`, BigNumber.js for the estimates.
- **No new price or P&L code.** The estimate delegates to the campaigns module's
  `estimateYearlyUsd`; prices come from `PricesContext`.

## File map

| Path | Role |
|---|---|
| `supabase/migrations/20260819120000_interest_positions.sql` | Table + index + four RLS policies. |
| `src/lib/constants/interest.ts` | `INTEREST_STATUS` (+ `InterestStatus`), `INTEREST_STATUS_RANK`, `INTEREST_WARNING_STATUSES`, `INTEREST_ENDS_SOON_DAYS`, `INTEREST_DAYS_PER_YEAR`, `INTEREST_STATUS_CLASSES` / `INTEREST_ALERT_CLASSES` (status tones), `INTEREST_POSITIONS_TABLE`, `INTEREST_ROUTE`, `INTEREST_ALERT_DISMISS_KEY`, `INTEREST_ALERT_NAMED_LIMIT`, `INTEREST_APR_KIND_OPTIONS`, and **all** user-visible copy (`INTEREST_COPY`). Imports `DEADLINE_SOON_DAYS` and the `AprKind` union from the campaigns constants rather than redefining either. |
| `src/lib/interest.ts` | Pure logic: `daysUntil`, `positionStatus`, `isWarningStatus`, `addDays`, `estimatePositionYearlyUsd` (delegates to `estimateYearlyUsd`), `positionTermDays`, `estimatePositionTermUsd` (yearly × termDays/365), `openPositions`, `sortPositions`, `summarizeAssetInterest`, `matchPlatformByName`, `buildPositionPrefill`. Types: `PositionTerm`, `AssetInterestSummary`, `PositionPrefill`. |
| `src/lib/interest.test.ts` | Vitest (46 cases): status boundaries (today, the exact 7-day edge, +8, past, null, unparseable), `addDays` month/year/leap crossings, the estimates and their null rules, term proration, sort order and stability, the open/summary helpers, platform-name matching, prefill derivation. |
| `src/lib/queries/interest.ts` | CRUD: `fetchInterestPositions(userId, { includeClosed })`, `createInterestPosition`, `updateInterestPosition`, `closeInterestPosition` (an update that sets `is_closed`; takes a second arg so it also re-opens), `deleteInterestPosition`. |
| `src/contexts/InterestContext.tsx` | Provider: `{ positions, loading, error, refresh, addPosition, updatePosition, closePosition, deletePosition }`. Loads **all** rows (open + closed) once per session; writes patch the local list in place. Mounted innermost in `src/main.tsx`. `useInterestContext` throws outside the provider. |
| `src/components/interest/InterestPositionForm.tsx` | The **shared** add/edit dialog, used by both entry points (Campaigns "Track" and the asset-detail section). Asset + platform `Select`s, quantity, rate + kind, program name, start/end dates, note. Writes through the context itself, so neither caller carries save logic. Quantity and rate leave as `toFixed()` strings. |
| `src/components/interest/display.ts` | Render-side wording (kept out of components, which carry no copy, and out of `lib/interest.ts`, which stays pure): `formatInterestDay`, `statusLabel`, `formatPositionRate` (reuses `formatApr`), `expiryPhrase` ("12 days left" / "Expired 3 days ago" / "ends today"), `alertSentence` (the dashboard sentence). |
| `src/components/interest/InterestBadge.tsx` | The Portfolio row indicator: `summarizeAssetInterest` → a tiny bordered pill (percent icon + rate + "+N") tinted by the loudest status, with per-position detail in a `Popover` (not a `Tooltip`: the pill sits inside the row's `Link`, so the trigger is a `<button>` whose `onClick` calls `preventDefault`/`stopPropagation` before the link sees it) plus a "View" link to `/assets/:id#${INTEREST_SECTION_ANCHOR}` — the id `AssetInterestSection` puts on its `<section>`. Returns `null` when the asset has no open position. |
| `src/components/asset-detail/AssetInterestSection.tsx` | The management home: this asset's open positions as cards (+ a "Show N closed" toggle), add / edit / close / reopen / delete, the campaign cross-link line, the shared dialog, and an `AlertDialog` delete confirmation. |
| `src/components/dashboard/InterestAlerts.tsx` | The two warning banners (expired = red, ends-soon = amber), max `INTEREST_ALERT_NAMED_LIMIT` (3) named positions each plus "and N more", each line linking to `/assets/:assetId`. Dismissal is one `sessionStorage` flag covering both banners. |

Automatic booking (added after v0.7.0; daily rows at first, one row per month
since):

| Path | Role |
|---|---|
| `supabase/migrations/20261129120000_interest_auto_book.sql` | Columns `auto_book` / `withholding_rate` / `last_booked_on`, CHECKs (`withholding_rate` in 0–1; `auto_book` needs `apr > 0`), partial unique index `interest_positions_one_auto_book (user_id, asset_id, platform_id) WHERE auto_book AND NOT is_closed`, the `book_daily_interest` RPC, and the `daily-interest-booking` cron. |
| `supabase/functions/_shared/interest-accrual.ts` | **The pure planner** (no deps, runs under Deno and Vitest — one file, imported by both, like `_shared/widget.ts`). `computeDailyInterest` (one day), `planDailyInterest` (the monthly plan), `monthEnd`, `formatMonthlyInterestNote` + `DAILY_INTEREST_NOTE_PREFIX` (the shared note prefix), `isDailyInterestRow`, `nativeCurrency` (mirror of `assetNativeCurrency`), `BALANCE_ADD_TYPES` / `BALANCE_SUBTRACT_TYPES` (mirror of the `balance.ts` rule). Exact decimal math on `BigInt` (half away from zero, = BigNumber `ROUND_HALF_UP`) so a value like 79.59525 rounds the same everywhere. |
| `src/lib/interest-accrual.test.ts` | Vitest: the daily worked examples (454.83/79.60/375.23, 312.67/54.72/257.95, USD 0.82); a full 30-day month on TRY 100,000 at 34% / 17.5% = 2,331.35 (gross 2,825.89, withholding 494.54, equal to the closed form); a mid-month deposit; a one-day first month; two missed months; a mid-month run (nothing); hand-entered days skipped; a hand row on the month's last day; base 0; end date mid-month; no price; eligibility; the note format; and **parity tests** that fail if the mirrored type sets or native-currency rule drift from `src/`. |
| `supabase/functions/book-daily-interest/index.ts` | Cron-only (`X-Cron-Token`, 401 otherwise — a user JWT is refused). Loads open `auto_book` positions + `price_cache` once; per position reads the whole asset+platform ledger through `_shared/fetch-all-pages.ts` (`order(date)` + `id` tiebreak, 1000 a page — the API caps responses, and a truncated read would book on a wrong balance), plans, then calls the RPC. Per-position try/catch; returns `{ date, positions, rows_booked, results[] }` with `status: booked / up_to_date / skipped / error` and, for a booking, each month's period, sums and row date. |
| `src/components/ui/switch.tsx` | shadcn-style `Switch` on `@base-ui/react/switch` (new primitive). |

Edits to **existing** files:

| Path | Change |
|---|---|
| `src/types/database.ts` | `InterestPosition` row interface + `InterestPositionInsert` / `InterestPositionUpdate` (numeric-as-string writes, hand-synced as ever). Later: `auto_book`, `withholding_rate`, `last_booked_on`; the client write types omit `last_booked_on` (server-written only). |
| `src/main.tsx` | `<InterestProvider>` mounted inside `<CampaignsProvider>`, wrapping `<App />`. |
| `src/lib/campaigns.ts` | Exports the previously module-private `daysBetweenIsoDays` **and** `isoDayToUtcMs` so the interest logic reuses the app's one ISO-day arithmetic instead of restating it. |
| `src/pages/DashboardPage.tsx` | `<InterestAlerts />` above the hero. |
| `src/components/portfolio/PortfolioRow.tsx` | `<InterestBadge assetId>` next to the ticker in **both** the desktop row and the mobile card. |
| `src/pages/AssetDetailPage.tsx` | `<AssetInterestSection asset>` between the platform table and the transaction list. |
| `src/pages/CampaignsPage.tsx` | A "Track" button per campaign card → `buildPositionPrefill(campaign, platforms, today)` → the shared dialog. One `trackPrefill` state doubles as "dialog open" and "what to prefill". `onTrack` threads through `CampaignGroup` → `CampaignCard`. |
| `package.json` | 0.6.0 → 0.7.0. |

## Schema (as shipped)

```sql
CREATE TABLE public.interest_positions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  asset_id    uuid NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
  platform_id uuid NOT NULL REFERENCES public.platforms(id) ON DELETE CASCADE,
  quantity    numeric NOT NULL,
  apr         numeric,          -- percent, e.g. 5.25; NULL when unrated
  apr_kind    text,             -- 'fixed' | 'variable' | 'up_to' (NULL iff apr NULL)
  label       text,             -- program name, "OKX TR fixed 105d"
  started_at  date NOT NULL DEFAULT current_date,
  expires_at  date,             -- NULL = flexible / no expiry
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  note        text,
  is_closed   boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_interest_positions_user_open
  ON public.interest_positions(user_id, is_closed);
```

RLS: four `auth.uid() = user_id` policies (select/insert/update/delete) — the
same per-user pattern as `retirement_scenarios`.

Notes on the foreign keys:

- `asset_id` / `platform_id` are **real** FKs (unlike `campaigns`, whose
  ticker/platform are free text from research): the user picks both from their
  own catalog. Cascade on delete, matching `holdings`/`transactions`.
- `campaign_id` is optional provenance and `ON DELETE SET NULL`: campaign rows
  are replaced wholesale by each research run, and the user's note must outlive
  them.
- The index covers the only read path (one user's rows, split by open/closed)
  and the `auth.users` FK — Postgres doesn't index FK columns automatically.

Later edits for automatic booking: `InterestPositionForm` (switch + withholding
% field, validation, conflict check), `AssetInterestSection` ("Auto" pill next
to the status pill + "Last booked …" / "Not booked yet" line),
`lib/interest.ts` (`findAutoBookConflict`, `withholdingPercentText`,
`withholdingFractionFromPercent`), `lib/queries/interest.ts` (a `23505` from
the unique index becomes `INTEREST_COPY.errorAutoBookDuplicate`),
`lib/constants/interest.ts` (copy), `supabase/config.toml`
(`[functions.book-daily-interest] verify_jwt = false`).

## Schema additions (automatic booking)

```sql
ALTER TABLE public.interest_positions
  ADD COLUMN auto_book        boolean NOT NULL DEFAULT false,
  ADD COLUMN withholding_rate numeric,   -- fraction 0–1, NULL = 0
  ADD COLUMN last_booked_on   date;      -- written only by book_daily_interest
```

`book_daily_interest(p_position_id, p_expected_last_booked_on,
p_new_last_booked_on, p_rows jsonb) → integer` — SECURITY INVOKER,
`search_path = ''`, EXECUTE revoked from `public, anon, authenticated` and
granted to `service_role` only. In one transaction it: locks the position
`FOR UPDATE`; requires it to be `auto_book AND NOT is_closed` and its
`last_booked_on` to still equal the planner's value (optimistic check — two
overlapping runs can't double-book); rejects a payload row with amount ≤ 0, a
date after the new `last_booked_on`, or a note not starting `Günlük faiz`;
refuses if any planned day already has a `Günlük faiz%` interest row on the
asset+platform (`(date AT TIME ZONE 'UTC')::date`); inserts the rows with
user/asset/platform **taken from the position**, `type = 'interest'`,
`fee = 0`; recomputes `holdings.balance` with the `balance.ts` rule (tax
included); advances `last_booked_on`.

## Logic

- **Status** (`positionStatus`) is `daysUntil(expires_at)` bucketed against
  `INTEREST_ENDS_SOON_DAYS` (= `DEADLINE_SOON_DAYS`, 7, imported from the
  campaigns constants so the horizon can't drift): `null` days → `flexible`
  (also the answer for an unparseable date — an unreadable date must never
  masquerade as a deadline), `< 0` → `expired`, `≤ 7` → `ends_soon`, else
  `active`. Nothing stores a status; it is recomputed on every read.
- **Day arithmetic** reuses `daysBetweenIsoDays` / `isoDayToUtcMs` from
  `src/lib/campaigns.ts` (both were module-private before this build) so there
  is one implementation of "whole days between two `YYYY-MM-DD` values".
  `addDays` builds on `isoDayToUtcMs` and returns `""` for an unreadable day.
- **Estimates** are BigNumber throughout. `estimatePositionYearlyUsd` delegates
  to `estimateYearlyUsd` (same `qty × price × apr/100`, same "null, never $0"
  rule for a missing/zero/junk input); `estimatePositionTermUsd` multiplies that
  by `termDays / INTEREST_DAYS_PER_YEAR` and is null for a flexible position or
  a zero/negative-length term.
- **Sort** (`sortPositions`) ranks by `INTEREST_STATUS_RANK` (expired 0,
  ends_soon 1, active 2, flexible 3), then by end date ascending, then stable
  input order, and copies the array rather than sorting in place. Because the
  loudest status sorts first, `summarizeAssetInterest` takes the head of the
  sorted list as both the badge's status and its leading position.
- **Prefill** (`buildPositionPrefill`) derives the end date from `lock_days`
  (today + lock days) in preference to the campaign's `deadline` — a deadline is
  when you may *join*, not when the money comes back; a `lock_days` of 0 or null
  is flexible and falls through to the deadline. `matchPlatformByName`
  normalizes both names to `[a-z0-9]` and takes an exact match first, otherwise
  the **shortest** containment match in either direction, so "OKX" resolves to
  "OKX" over "OKX TR" when both exist. Null when nothing resembles it; the
  dialog then asks.
- `PositionPrefill` has **all fields optional** because the two entry points
  know different things: a campaign card knows platform/rate/term but not the
  asset; the asset-detail section knows only the asset.

- **Automatic booking** (`planDailyInterest`): from
  `max(started_at, last_booked_on + 1)`, `bookablePeriods` yields one period
  per calendar month — bookable only once the month's last day is before
  `today` (the home day, `Intl.DateTimeFormat("en-CA", { timeZone:
  HOME_TIMEZONE })`, same as `take-snapshots`), or, for a month holding
  `expires_at`, once `expires_at` is before `today` (period ends at
  `expires_at`). For each day D of a period: a day with an existing
  `isDailyInterestRow` is `already_booked` (no interest; its amount is already
  in the ledger); otherwise base = signed sum of every ledger row whose UTC date
  is `< D` **plus the net accrued earlier in this period** (virtual
  compounding); `computeDailyInterest` → `accrued` or `nothing_due`. The
  period's gross / withholding / net are the sums of the daily rounded figures;
  a positive net becomes one row dated the period's last day — or, when that day
  already has a daily-interest row, the latest day of the period without one
  (the deployed RPC refuses a second `Günlük faiz` row on a day). The row joins
  the ledger so the next month compounds on it. `lastBookedOn` = the last
  period's last day, rows or not. Note:
  `Günlük faiz %{rate}, {YYYY-MM} (brüt {gross}, stopaj {withholding})`. A non-currency asset
  with no fresh (`STALE_PRICE_MS`) positive `price_cache` value in its native
  currency (`price_usd` for USD, `price_try` for TRY, looked up by
  `price_id ?? ticker`) returns `no_price` and nothing advances. Row dates are
  `YYYY-MM-DDT00:00:00Z`; `unit_price` 1 / cached price; `price_currency` =
  native currency; `total_cost = amount × unit_price` exact.

## Frontend notes & gotchas

- The context deliberately loads **closed rows too** (`includeClosed: true`), so
  the asset-detail history toggle costs no second round-trip. Every consumer
  that wants live rows filters through `openPositions` — the dashboard banners
  and the portfolio badge both do.
- `closePosition(id, isClosed = true)` keeps the row in the local list with
  `is_closed` flipped (it is an archive, not a removal) and doubles as the
  "Reopen" action on a closed card; `deletePosition` removes it, behind an
  `AlertDialog` confirmation.
- The shared dialog re-seeds on the **closed→open transition, during render**
  (the `wasOpen` pattern from `ScenarioNameDialog`), not in a `useEffect` keyed
  on `prefill`: both callers build the prefill object inline, so an effect
  dependency on its identity would re-seed the form on every render.
- Both `quantity` and `apr` are `numeric` columns, so `InterestPositionInsert` /
  `InterestPositionUpdate` widen both to `number | string` and the form sends
  `BigNumber.toFixed()` strings. `apr_kind` is written null iff `apr` is null —
  the same invariant `campaigns` keeps.
- Status colors (amber/red) are applied through `INTEREST_STATUS_CLASSES` /
  `INTEREST_ALERT_CLASSES`, **never** `gainLossClass`. Same amber as the
  campaigns staleness banner. This is the rule Component 15 follows for APRs:
  not P&L, not the P&L palette.
- The dashboard banner reads `sessionStorage` once in a `useState` initializer,
  so dismissal survives navigation within the session and dies with the tab.
  One flag covers both banners.
- The campaign cross-link counts the latest run's **non-expired** rows whose
  `asset_ticker` matches this asset's ticker, case-insensitively — by ticker
  string, never by asset id, because campaign tickers are free text that may not
  exist in the catalog.
- Quantities render through the shared `formatAmount(value, category)` so a fiat
  time deposit doesn't print eight crypto decimals.
- Nothing in this component's client code imports the P&L engine, `usePnL`, or
  `HoldingsContext`, and nothing in it books. The only writer to the ledger is
  the server-side `book-daily-interest` path.
- The form checks "one open auto-booking position per asset+platform" against
  the loaded positions first (`findAutoBookConflict`) so the message is clear;
  the partial unique index is the backstop. Editing a **closed** position is
  not checked (the index ignores closed rows), but **reopening** it while
  another auto position is open fails with the same `23505`.
- With the switch off, the form leaves `withholding_rate` untouched (the field
  is hidden), so switching back on restores it.
- Booked rows reach the client on its next load of transactions/holdings; the
  app does not subscribe to them.

## Deviations from the pre-build plan

- **Migration timestamp**: `20260819120000` (the plan pencilled in
  `20260818090000`). Still after `20260817120000_campaigns.sql`, which it
  references.
- `src/lib/campaigns.ts` exports `isoDayToUtcMs` as well as
  `daysBetweenIsoDays` — `addDays` needs the parse half, and duplicating it
  would have restated the one thing the export was meant to prevent.
- `display.ts` has **no `statusOf`**: components import `positionStatus` from
  `src/lib/interest.ts` directly rather than through a second name for the same
  function.
- `INTEREST_STATUS_RANK` and `INTEREST_WARNING_STATUSES` live in the constants
  file (the plan implied they'd sit inline in `lib/interest.ts`), so the
  ladder's ordering is stated once next to the ladder itself.

## Open questions / recorded extensions

- **Quantity vs balance** — still never reconciled; automatic booking uses
  the balance and ignores the quantity.
- **No retroactive correction** — a transaction back-dated into an already
  booked month, or a rate edit, does not re-book it. A rate edit does apply to
  the whole current month (it is calculated when the month is booked).
- **One price per run** — a catch-up over several months prices every row at
  the current cached price, not that month-end's.
- **RPC contract unchanged** — the monthly rule fits the deployed
  `book_daily_interest` (rows dated ≤ the new `last_booked_on`, note prefix
  `Günlük faiz`, one such row per day). The migration's comments still describe
  daily rows; the migration is applied and was not edited.
- **No DB-level uniqueness per day** — the 484 hand-entered rows were not
  checked for duplicates, so no unique index on (asset, platform, day); the
  planner skip + RPC check + optimistic `last_booked_on` lock cover it.
