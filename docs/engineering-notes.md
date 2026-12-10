# Engineering notes

The implementation rules the code cannot state on its own. Everything else about
how the app is built is read from the code and its comments; what the app must
do is in [components/](components/README.md); setup, deploy and operator
runbooks are in the repo [README](../README.md).

**What belongs here:** an invariant that spans several files, a fact about an
external API, a production-data fact, or a gap between the spec and the build.
**What does not:** file maps, what a function does, anything a comment at the
code site can say. When a note stops being true, delete it.

This file replaced the per-component `technical/` docs on 2026-12-07. Each of
their notes was checked against the code first: about 270 were already written
as comments where they apply, about 30 were no longer true, and the rest are
below.

## Rules that span the codebase

- **Page every unbounded read.** The Supabase API returns at most 1,000 rows and
  drops the rest without an error. Any read that can pass 1,000 rows goes
  through `fetchAllPages` (`supabase/functions/_shared/fetch-all-pages.ts`,
  re-exported for the client).
- **Money is `numeric` in the database and BigNumber in the engine.** Bulk import
  writes amounts as strings. The single "Add transaction" path still sends JS
  numbers, so a quantity with more than about 15 significant digits loses
  precision there.
- **`verify_jwt` is not an auth check.** The anon key is a valid JWT and ships
  in the public bundle. Every edge function decides its caller itself:
  `authorizeRequest` for user-facing functions, the `X-Cron-Token` comparison
  for cron-only ones.
- **The balance rule exists twice.** `holdings.balance`
  is written by the client (`src/lib/balance.ts`, using `ADD_TYPES` /
  `SUBTRACT_TYPES`) and by the `bulk_insert_transactions` RPC, which carries its
  own copy of the type lists (it missed `tax` until 2026-12-10). Change both
  together.
- **The home timezone is defined in four places:** `HOME_TIMEZONE` in
  `src/lib/config.ts`, in `supabase/functions/_shared/constants.ts`, and as a
  literal in the `price_cache_roll_baseline` trigger
  (`supabase/migrations/20261117120000_watchlist.sql`) and the
  `enqueue_snapshot_rebuild` trigger
  (`supabase/migrations/20261209120000_snapshot_rebuild_queue.sql`).

- **The MCP function runs app code from a bundle.** The edge runtime cannot
  resolve the app's extensionless `@/` imports, so `npm run build:mcp` bundles
  `src/lib/mcp/index.ts` into `supabase/functions/mcp/_generated/` (gitignored).
  Run it before serving or deploying `mcp`, or the function serves stale (or no)
  app logic. Requires Deno 2.9+ locally.
- **MCP auth is Supabase Auth's OAuth 2.1 server.** Tokens are ordinary user
  JWTs, so `authorizeRequest` and RLS apply unchanged. The OAuth server must be
  enabled in the dashboard (it is off by default), with the consent path
  `/oauth/consent` and dynamic client registration on; `site_url` must be the
  production app URL, since the consent redirect is built from it.
- **Owner views scope by platform; the shared providers stay raw.** Holdings,
  transactions, snapshots and interest providers always hold everything: the
  snapshot writer, balance checks, the negative-balance alert, the platform
  delete guard, imports and household-only pages need it. In-scope hooks read
  `useOwnerScope()` instead, which in Hane (or with < 2 owners) hands back the
  providers' own arrays. `platforms.name` is the key (snapshot `by_platform` /
  `by_asset[].platform`, `${ticker}|${platformName}`, imports, MCP); the
  owner-aware label is display only and must never be used as a key.
- **A typed platform reference resolves in one place** (`resolvePlatform`,
  `src/lib/transactions/importRows.ts`): exact name first, then the household
  label, then a display name only one platform has; ties are errors, never
  last-wins. The import grid's lookup map and the MCP connector both build on
  it; the grid only gets labels when its caller passes the owners.

## Scheduled jobs

Checked against production `cron.job` on 2026-12-07. Times are UTC. Every job
reads `functions_url` and `cron_token` from Vault and sends `X-Cron-Token`. A
later `cron.schedule` with the same name replaces the earlier one, so the last
migration that schedules a job is the one in effect.

| Job | Schedule | Calls |
|---|---|---|
| `hourly-intraday-snapshot` | `0 * * * *` | `fetch-prices` with `{"force": true, "intraday": true}`, which then calls `take-intraday-snapshots` |
| `daily-portfolio-snapshot` | `55 20 * * *` (23:55 Istanbul) | `take-snapshots` directly |
| `daily-interest-booking` | `10 21 * * *` (00:10 Istanbul) | `book-daily-interest` |
| `daily-benchmark-history` | `30 21 * * *` | `fetch-benchmark-history` |
| `weekly-campaign-research` | `0 4 * * 1` | `research-campaigns` |
| `weekly-index-constituents` | `0 2 * * 6` | `fetch-index-constituents` (added 2026-12-07; not yet seen in production `cron.job`) |
| `snapshot-rebuild` | `*/5 * * * *` | `backfill-snapshots` with no user, only while `snapshot_rebuild_queue` has a row (added 2026-12-09) |

**Automatic snapshot rebuild.** A trigger on `transactions` upserts
`snapshot_rebuild_queue` (one row per user, earliest stale day) for any write
whose UTC calendar day of `date` (the day the backfill replays it on) is before
today in Istanbul; updates that leave `date`, `type`, `amount`, `asset_id`,
`platform_id` unchanged are ignored. The cron caller makes `backfill-snapshots`
claim rows quiet for 2 minutes (`claim_snapshot_rebuilds`, which also skips a
row claimed in the last 10 minutes), rewrite that user's existing snapshot rows
from `from_date` to yesterday as the service role, and call
`finish_snapshot_rebuild`, which deletes the row only if `requested_at` is
unchanged since the claim. A row stuck at `attempts = 5` with a `last_error` is
a rebuild that kept failing; the function's logs carry one `[rebuild]` line per
run. The nightly `daily-interest-booking` moves a running interest row's date
forward every night, so every night it queues a rebuild of the last two days,
which replaces the 23:55 snapshot of the day just ended with a
historical-close one (US closes instead of the 20:00 UTC price).

Hourly `intraday_snapshots` are never rebuilt. The client drops rows captured
before the latest `audit_log` write to a transaction dated before today (read on
every snapshots load, which a transaction save triggers); the 1D headline itself
comes from the daily-return lookups, not from these rows.

The daily snapshot does not refresh prices first. It uses whatever the 20:00
hourly run wrote, so its prices are up to 55 minutes old, and nothing sends
`snapshot: true` to `fetch-prices` any more: that branch of the function is
unreachable.

## Data traps

- **Deleting a platform deletes its whole transaction history.**
  `transactions.platform_id` and `holdings.platform_id` are `ON DELETE CASCADE`.
  The only guard is a UI check for holdings with a positive balance, so a fully
  sold-out platform deletes without a warning.
- **Bulk import only works for the admin.** Unknown tickers create catalog
  assets, which RLS limits to `is_admin()`. The RPC also looks up the cash asset
  with `user_id = <caller>`, which no longer matches for other users now that
  the catalog is global, so their sells and funded buys raise "fiat asset row
  missing".
- **A `manual` asset has no way to get a price in the app.** Users can only read
  `price_cache`; the row (key = `price_id ?? ticker`) has to be upserted with
  SQL or the service role. Production had no manual-priced asset on 2026-12-07.
- **Do not add a unique index on interest rows per (asset, platform, day).**
  Production already holds a day with more than one such row (checked
  2026-12-07), so the index would fail to apply. Duplicate booking is prevented
  by the planner skip, the RPC's day check and the `last_booked_on` optimistic
  lock.
- **Production holds 19 synthetic monthly fuel rows** (note prefix
  `Estimated monthly fuel ·`). They deliberately have no odometer reading and
  are not full tanks; adding either would corrupt pace, intervals and
  consumption.
- **The vehicle service-visit row cannot be created or edited in the UI.** A car
  without one is fixed with SQL (`item_kind = 'service_visit'`). Never route
  that row through `MaintenanceItemForm`, which would save it back as `service`.
- **"Database error saving new user" on signup means the email is not in
  `signup_allowlist`.** The allowlist trigger on `auth.users` raises it; it is
  not a database fault.

## External APIs

- **Tavily `output_schema`** requires a `description` on every property and
  rejects union types such as `["number", "null"]`. Model a nullable field as an
  optional single-type field left out of `required`.
- **Day change uses the `price_cache` baseline on purpose.** Do not swap in
  Yahoo's `chartPreviousClose`: for a US stock in the Istanbul morning it is the
  close before the last session, not the day-start price.
- **`resolve-tickers` still serves a `{ query }` search** to any signed-in user,
  but the app only sends `{ tickers }`. Each search hit upserts a `price_cache`
  row.
- **Fuel price sources** that need no key are listed in
  [prior-art/vehicle-cost-of-ownership.md](prior-art/vehicle-cost-of-ownership.md).
- Carried over from the old docs and not re-verified: Yahoo's `v7/quote` is
  crumb-gated, which is why extended-hours prices come from `includePrePost`
  candles on the chart endpoint; and Yahoo's BIST quotes run about 15 minutes
  late, which is why `paribu_bist` is seeded as the first source.

- **Index member lists (Stock exposure).** Checked 2026-12-07 from a laptop:
  State Street's SPYM holdings xlsx downloads without auth (sheet 1: "As of
  DD-Mon-YYYY" in B3, header row with Ticker in B and Weight in E, weight in
  percent; cash lines have ticker `-`, futures are named "… FUT …"). Nasdaq's
  `api.nasdaq.com/api/quote/list-type/nasdaq100` returns members with market
  cap only and repeats Alphabet's company cap on both GOOGL and GOOG — sum it
  once. Invesco's QQQM holdings download answers 406 to scripts, and Yahoo's
  `topHoldings` lists only the top 10. Both hosts need a browser User-Agent.
- **`canonicalTicker` exists twice:** `src/lib/tickers.ts` (asset tickers) and
  `supabase/functions/_shared/index-constituents/parse.ts` (stored
  constituents), each with the share-class alias map. Change both together or
  stocks stop matching.

## Frontend traps

- **The theme key lives in two places.** The pre-paint script in `index.html`
  and `ThemeContext` both hardcode the `localStorage` key `"theme"` and the
  `.dark` class. Change one without the other and the wrong-theme flash returns.
- **`next-themes` is not the theme system.** No provider is mounted; its only
  use is the toast component, which therefore follows the OS scheme, not the app
  toggle. Use `useTheme` from `ThemeContext`.
- **A persisted default needs a new key.** `usePersistedState` always prefers the
  stored value, so changing a default means changing the key suffix (the hero's
  view mode is `dashboardHero.viewMode.v2` for this reason).
- **Adding a field to `RetirementScenarioInputs`** also needs it in the
  hand-maintained `StoredRetirementScenarioInputs` list and a default in
  `normalizeScenarioInputs` (`src/lib/retirement/scenario.ts`). TypeScript does
  not flag the omission, and old rows come back without the field.
- **A vehicle write backfills the exchange rate into the database but not into
  the `rates` array the session holds**, so a figure that needs it is only right
  after a reload. Do not fix this by calling `TransactionDataContext.refresh()`:
  it refetches every transaction and couples two independent providers.
- **Retirement TRY figures:** future values are shown at today's live `usd_try`,
  and the Compare tab's tax brackets use a hardcoded TL/USD rate
  (`src/lib/retirement/tax/constants.ts`) that the UI cannot edit.
- **`react-refresh/only-export-components` fails on every context file** by
  convention; it is not a regression.

## Where the build falls short of the spec

- **[05 Price Engine](components/05-price-engine.md), "Manual price entry":**
  no UI or write path exists (see Data traps).
- **[10 Snapshots](components/10-snapshots-performance.md), "the daily snapshot
  runs after the price refresh":** the scheduled job does not refresh first (see
  Scheduled jobs).
- **[13 Retirement Planning](components/13-retirement-planning.md), custom
  comparison options:** existing options can be edited, but there is no way to
  create one, and no preset uses the flat-rate tax rule.
