# Component 2: Database Schema & Auth — Technical (this build)

> Layer: React/Vite/Supabase implementation. Contract → [../02-database-schema-auth.md](../02-database-schema-auth.md)

## Stack

- **Supabase Postgres** for storage; **Supabase Auth** (email/password) for identity.
- **Row-Level Security (RLS)** on every table is the per-user isolation mechanism.
- **Edge Functions / pg_cron / pg_net** drive the price/snapshot writes (owned by other components; this doc only notes the tables they write to).
- Frontend: **React 19 + Vite + TypeScript**, shadcn/ui form primitives, React Router 7 for the protected-route gate.
- All money/quantity columns are Postgres `numeric`; the client uses **BigNumber.js** and writes `numeric` as strings to preserve precision (see `src/types/database.ts` insert helpers).

## File map — real paths + one-line role each

**Migrations** (`supabase/migrations/`, append-only, timestamp-prefixed, applied in order):

| File | Role |
|------|------|
| `20260520000000_init.sql` | **Baseline schema.** Creates the `transaction_type` enum; all tables (`signup_allowlist`, `platforms`, `assets`, `holdings`, `transactions`, `price_cache`, `snapshots`, `exchange_rates`); indexes; restores `public`-schema grants; enables RLS + per-user policies; defines `enforce_signup_allowlist()` + its `BEFORE INSERT` trigger on `auth.users`; defines `seed_user_data(uuid)`; schedules the daily snapshot cron. |
| `20260522000000_benchmark_prices.sql` | Adds global `benchmark_prices` table (index daily-close history) + read-only RLS for authenticated. |
| `20260524000000_bulk_insert_transactions.sql` | Adds `bulk_insert_transactions(jsonb)` RPC (atomic multi-row insert + auto cash-side children + balance recompute). `SECURITY INVOKER` so RLS still applies. |
| `20260529234241_asset_price_id_column.sql` | Adds `assets.price_id` (provider fetch key, decoupled from display `ticker`); backfills `price_id = ticker`. Behavior-neutral. |
| `20260530000311_asset_yahoo_retarget.sql` | Retargets crypto + tokenized gold to Yahoo `*-USD` symbols, renames stablecoins (display only), re-keys `price_cache`. |
| `20260531000000_asset_icon_url_column.sql` | Adds `assets.icon_url` (optional manual logo override). Additive. |
| `20260601000000_stablecoin_yahoo_retarget.sql` | Retargets USDT/USDC to Yahoo, re-keys `price_cache`, and re-defines `seed_user_data` to the Yahoo-priced model. |
| `20260602000000_demand_driven_price_refresh.sql` | Repoints the daily cron from `take-snapshots` to `fetch-prices` with `{force, snapshot}` (demand-driven refresh). No schema change. |
| `20260610000000_global_asset_catalog.sql` | Flips assets to a global admin-managed catalog: deletes other users' seed-duplicate asset rows, swaps assets RLS to global-read/admin-write, reseeds seed_user_data to platforms-only. |
| `20260615000000_intraday_snapshots.sql` | Adds per-user `intraday_snapshots` table (timestamp-keyed, totals-only: `captured_at`, `total_usd`, `total_try`) + index `idx_intraday_user_captured` + four `auth.uid() = user_id` RLS policies. Rolling 24h window — written hourly, pruned by `take-intraday-snapshots`. |
| `20260615000100_schedule_intraday_snapshot_cron.sql` | Schedules pg_cron `hourly-intraday-snapshot` (`0 * * * *`) → POSTs `fetch-prices` with `{force, intraday}`. No schema change. |
| `20260809175909_create_manual_prices.sql` | Adds global `manual_prices` table (hand-entered historical closes, PK `price_id`+`price_date`, TRY default) read by `backfill-snapshots` to fill dates Yahoo/TEFAS lack (fresh BIST IPOs). Shared-read RLS (`SELECT` to authenticated), no write policy — rows entered via SQL/service role. |
| `20260809192006_add_tax_transaction_type.sql` | Adds `tax` to the `transaction_type` enum — taxes charged to a cash account (e.g. Midas' monthly fund stopaj). Subtracts from the fiat balance; neutral to net invested and never an external flow (the charge surfaces as P&L loss). |
| `20260815120000_retirement_scenarios.sql` | Adds per-user `retirement_scenarios` table (`name`, `is_default`, `inputs jsonb` mirroring `RetirementScenarioInputs`) + index `idx_retirement_scenarios_user_created` + partial unique index `idx_retirement_scenarios_one_default_per_user` on `(user_id) WHERE is_default` (the "exactly one default" invariant, DB-enforced) + four `auth.uid() = user_id` RLS policies. Backs Component 13's persistence contract. |
| `20260819120000_interest_positions.sql` | Adds per-user `interest_positions` table (`asset_id`/`platform_id` FKs into the user's own catalog, `quantity`, nullable `apr`/`apr_kind`, `label`, `started_at`, nullable `expires_at` = flexible, `campaign_id` FK `ON DELETE SET NULL`, `note`, `is_closed`) + index `idx_interest_positions_user_open` on `(user_id, is_closed)` + four `auth.uid() = user_id` RLS policies. Backs Component 16. Informational only: no ledger effect — rows never touch `holdings`, `transactions` or any P&L figure (the only trigger is the audit one from `20261201120000`). |
| `20261117000000_benchmark_cron_token.sql` | Re-schedules pg_cron `daily-benchmark-history` (same 21:30 UTC, same body) with the `X-Cron-Token` header, which `fetch-benchmark-history` now requires. Apply before deploying that function. |
| `20261117110000_app_admins.sql` | Adds `app_admins` + `is_admin()`, seeds the existing admin as the sole distinct owner of `assets` (aborts if there is more than one; no-op on an empty DB), and recreates `assets_insert`/`assets_update`/`assets_delete` on `is_admin()` instead of a literal uuid. |
| `20261118000000_asset_price_sources.sql` | Adds `asset_price_sources` (ordered per-asset price sources + health; shared-read, `is_admin()` writes; deferrable `unique (asset_id, priority)`), the `assets_default_price_source` `AFTER INSERT` trigger on `assets`, a rule-based seed for existing yahoo/tefas assets, and `watchlist_items.asset_id` (backfilled, not null, `unique (user_id, asset_id)`; old pricing columns made nullable). See Component 5 / 19. |
| `20261201120000_audit_log.sql` | Adds append-only `audit_log` (`table_name`, `op`, `row_id`, owner `user_id` without FK, `actor_id` = `auth.uid()`, `actor_role` = JWT role or `session_user`, `client` = `application_name`, `old_row`/`new_row` jsonb) + `audit_row_change()` (`SECURITY DEFINER`, `search_path = ''`, skips no-op updates, execute revoked from API roles) wired as `AFTER INSERT OR UPDATE OR DELETE` row triggers on `transactions` and `interest_positions`. RLS: owner `SELECT` only; all writes revoked from `anon`/`authenticated`. |

**Types & client:**

- `src/types/database.ts` — hand-written row interfaces mirroring the schema (`Platform`, `Asset`, `Holding`, `Transaction`, `PriceCache`, `Snapshot`, `ExchangeRate`, `BenchmarkPrice`, `RetirementScenario`, `InterestPosition`), the `TransactionType` union, the `SnapshotBreakdown` shape, and `*Insert` / `*Update` helper types (numeric-as-string on writes). Kept in sync with migrations **by hand** — there is no generated-types step in the loop.
- `src/lib/supabase.ts` — single `createClient` instance from `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`; throws at startup if either env var is missing (no local dev server → a missing Vercel env var would otherwise ship silently broken).

**Auth UI & state:**

- `src/contexts/AuthContext.tsx` — `AuthProvider` + `AuthContext`. Holds `{ user, session, loading, isAdmin }` (`isAdmin` from `supabase.rpc("is_admin")`, fetched once per signed-in user id, false while unknown); exposes `signIn` / `signUp` / `signOut`. Restores the session on mount via `getSession()`, subscribes to `onAuthStateChange`. After a successful `signUp` it calls `supabase.rpc("seed_user_data", { p_user_id })` (best-effort; logs on failure).
- `src/hooks/useAuth.ts` — `useAuth()` consumer hook; throws if used outside `AuthProvider`.
- `src/components/auth/LoginForm.tsx` — email/password form; on success `navigate("/", { replace: true })`.
- `src/components/auth/SignupForm.tsx` — email/password/confirm form; client-side password-match check; on success navigates into the app (auto-confirm, no email step).
- `src/components/auth/ProtectedRoute.tsx` — spinner while `loading`; `<Navigate to="/login">` when no `user`; else `<Outlet/>`.
- `src/pages/LoginPage.tsx` / `src/pages/SignupPage.tsx` — page shells wrapping the forms.
- `src/main.tsx` — mounts `<AuthProvider>` around the router.

## Data layer — migrations, RLS, auth

**RLS / isolation.** Each per-user table (`platforms`, `holdings`, `transactions`, `snapshots`, `intraday_snapshots`, `retirement_scenarios`, `interest_positions`) has four `auth.uid() = user_id` policies (`select`/`insert`/`update`/`delete`). `assets` follows the **shared-read** pattern instead: a single `SELECT … TO authenticated USING (true)` so every authenticated user reads the whole catalog, plus INSERT/UPDATE/DELETE policies gated to `(select public.is_admin())` (`asset_price_sources` uses the same shared-read / admin-write pattern) — see migration `20260610000000_global_asset_catalog.sql` (introduced the split, with a literal admin uuid) and `20261117110000_app_admins.sql` (current policies). **Admin.** `public.app_admins (user_id uuid PK → auth.users ON DELETE CASCADE)` lists admins; RLS lets a user select only their own row and there are no write policies (add/remove admins via SQL Editor or a migration). `public.is_admin()` (`STABLE`, `SECURITY DEFINER`, `search_path = ''`) returns whether `auth.uid()` is in it; execute granted to `authenticated` only. `price_cache`, `exchange_rates`, `benchmark_prices`, `manual_prices` have a single `SELECT … TO authenticated USING (true)` and **no** write policy — service-role writes (edge functions) bypass RLS. `audit_log` has one owner-only `SELECT` policy and no write grants for `anon`/`authenticated`; only the `audit_row_change()` trigger writes it (inspect history via SQL: `select * from audit_log where table_name = 'transactions' and row_id = '…' order by id`). `signup_allowlist` has RLS enabled and **zero** policies, so only the service role and `SECURITY DEFINER` functions can touch it.

**Signup gate.** `public.enforce_signup_allowlist()` (`SECURITY DEFINER`, `SET search_path = public`) runs as a `BEFORE INSERT` trigger on `auth.users`: it raises if `email` is null, or if `LOWER(NEW.email)` is not in `signup_allowlist`, rolling back the insert. Because it's a DB trigger it can't be bypassed from the client. The Supabase Auth "Allow new users to sign up" provider toggle stays **on** — gating lives in the trigger, not the provider. Operator workflow (Studio → SQL Editor): `INSERT INTO public.signup_allowlist (email, note) VALUES (LOWER('x@y.com'), 'who');` / `DELETE …` / `SELECT email, added_at, note …`.

- `init.sql` ships an **empty** `signup_allowlist`, so a DB created from the baseline starts with nobody allowed through except rows an operator inserts. The live DB carries its own accumulated rows.
- **Error UX gotcha.** Supabase surfaces the trigger exception as a generic `Database error saving new user`, not a clean allowlist message. To improve: swap the trigger for a "Before User Created" Auth Hook and shape the error JSON (the Auth Hook needs dashboard configuration; the trigger does not).

**Seeding.** `public.seed_user_data(p_user_id uuid)` (`SECURITY DEFINER`, guarded by `IF p_user_id IS DISTINCT FROM auth.uid() THEN RAISE`) inserts the defaults. **The authoritative body lives in `20260610000000_global_asset_catalog.sql`** (the last `CREATE OR REPLACE` in the migration chain). It seeds **8 platforms only** (IBKR, Midas, Midas Kripto, Paribu, OKX, Binance, Enpara, Fiziksel) and **no assets** — assets are the single global catalog every user already shares, so they are not re-seeded per user. Execute is revoked from `PUBLIC`, granted to `authenticated`. Called from `AuthContext.signUp` post-signup.

**Auth flow.** `supabase.auth.signInWithPassword` / `signUp` / `signOut`; session restored via `getSession()` and tracked via `onAuthStateChange`. Local Supabase runs with **auto-confirm**, so signup logs the user straight in (no email step) — production may differ.

## Notes & gotchas

- **New users get 0 assets.** `seed_user_data` seeds **8 platforms and no assets** — every user reads the shared global asset catalog instead.
- **Three `seed_user_data` definitions exist across the migration chain** (`init.sql`, then `20260601000000_…`, then `20260610000000_…`, each `CREATE OR REPLACE`ing the last). Last-applied wins: `20260610000000_…` is the source of truth, and it is the only one to edit.
- **Session identity guard (both paths).** `AuthContext` routes `getSession()` *and* `onAuthStateChange` through one `applySession` that bails out of `setUser`/`setSession` when `access_token` / `user.id` are unchanged. Two hazards need this: (1) on mount `getSession()` and `onAuthStateChange`'s `INITIAL_SESSION` race — whichever lands second carries the same id but a fresh object reference, and an unguarded set flips `user` a second time, firing every `[user]` effect twice (two identical `fetchTransactionsForAllAssets` calls, doubled snapshot/holdings loads); (2) `TOKEN_REFRESHED` on tab-focus return swaps the reference the same way. Keep both paths guarded.
- **Numeric-as-string.** `numeric` columns are written as `BigNumber.toFixed()` strings (see `*Insert` types); reads come back as JS `number` via supabase-js. Don't "simplify" inserts to raw numbers.
- **Hand-written types drift risk.** `src/types/database.ts` is not generated; any column change in a migration must be mirrored there by hand.
- **`bulk_insert_transactions` mirrors TS logic.** Its add/subtract balance sets and cash-pairing rules duplicate `src/lib/balance.ts` / `src/lib/cash.ts` / `src/lib/constants/transaction-types.ts`. If those constants change, update the RPC in lock-step (it is `SECURITY INVOKER`, so RLS protects the writes).

## Setup / commands

> Read-only doc; commands listed for reference — this build pushes to prod (commit → push → test live), there is no local dev server in the normal loop.

- Apply migrations to the linked project: `supabase db push` (or the Supabase MCP `apply_migration`). Migrations are append-only — never edit an applied file; add a new timestamped one.
- Env (set in `.env.local` for any local run, and in the Vercel project for prod): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Missing either → the client throws at startup by design.
- Onboard a user: add their email to `public.signup_allowlist` (SQL Editor / Table Editor), then share the prod URL; they sign up and are auto-seeded.
- Local stack with auto-confirm: `supabase start` (auth auto-confirms; no email setup needed).
