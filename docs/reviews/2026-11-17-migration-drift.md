# Migration drift: repo vs prod Supabase (2026-11-17)

Read-only on prod (SELECTs, `db dump`, `db diff`, `backups list`, `functions list/download`). Nothing was written to prod.

## What happened

On 2026-09-04, `20260904120000_vehicle` went to prod through the CLI: its history row has 33 statements, which is how the CLI splits a file. The five follow-ups were then applied through the Supabase MCP `apply_migration`. That tool records each migration as a single statement and takes the version from the time it ran (08:40 to 10:00 UTC). The repo files got hand-picked timestamps from 16:00 onward. The changes are the same, but the versions differ.

The remote versions sort *before* `20260904120000`, which creates the table they alter. So renaming the repo files to the remote versions would break `db reset` and preview branches. Don't do it.

## 1. Remote-only → local mapping

| Remote (prod history) | Repo file | Content difference | Effect in prod data |
|---|---|---|---|
| 20260904084020 vehicle_maintenance_groups | 20260904160000 | remote also matches `'%kayi%'` | 2 rows match, both already `long_life` |
| 20260904094044 vehicle_item_kind | 20260904190000 | repo also matches `'%disk%'` | 0 rows match |
| 20260904095127 vehicle_auto_close | 20260904220000 | repo's `cost_category` COMMENT is longer | Prod has the shorter comment. Cosmetic only. |
| 20260904100000 vehicle_service_visit | 20260905090000 | identical (comments aside) | none |
| 20260904100014 vehicle_service_cadence | 20260905120000 | repo also renames `'motor yağı ve filtre%'` | 0 rows match. 1 `Engine oil` and 1 `Oil filter` are present. |

## 2. Local-only files: are they in effect in prod?

| File | Verdict | Evidence |
|---|---|---|
| 20260904160000 | fully applied | `item_group` text NOT NULL default 'routine', CHECK on 3 values, comment matches |
| 20260904190000 | fully applied | `item_kind` column present. Its CHECK has since been widened by the service_visit file. |
| 20260904220000 | fully applied (comment text differs) | category CHECK has no `tyres`, 0 `tyres` rows, `cost_category` set on 7 rows |
| 20260905090000 | fully applied | item_kind CHECK includes `service_visit`, `idx_vehicle_one_service_visit` (unique, partial) exists, 2 service_visit rows |
| 20260905120000 | fully applied | `every_n_services` with CHECK > 0, set on 6 rows, oil split done |
| 20261117000000 benchmark_cron_token | not applied (genuinely new) | `daily-benchmark-history` job has no `X-Cron-Token` header |

## 3. Schema that exists only on one side

- `db diff --linked --schema public` compares a shadow database built from main's 32 migrations with prod. Its only output is `create extension pg_net with schema public`. That comes from the base image: prod has pg_net in `public`, and the shadow image already ships it in another schema. It is not real drift. It is an old advisor warning about an extension in `public`.
- Cron: prod has 4 jobs, all created by repo migrations.
- Vault: prod has `cron_token` and `functions_url`. They were set by hand, which is expected. They are not in any migration and not in the dump.
- Nothing in the repo is missing from prod except the three new migrations.

## 4. Are the three new migrations safe?

All three are safe. They were dry-run on a restored copy of prod (section 6).

- **20261117000000 benchmark cron.** Prod's `daily-benchmark-history` job doesn't send the token, and deployed `fetch-benchmark-history` is still the 2026-09-04 build, which doesn't check for one. Apply the migration first, then deploy the function. The job id changes; that is harmless.
- **20261117110000 app_admins.** Precondition: `count(distinct user_id) from public.assets` = **1**. Neither `app_admins` nor `is_admin()` exists in prod yet. Apply it before the frontend that calls `rpc('is_admin')` goes live.
- **20261117120000 watchlist.** Neither `watchlist_items` nor the `baseline_*` columns exist. Adding the columns is metadata-only (nullable, no default), so the lock on `price_cache` is brief. Apply it before deploying that branch's `fetch-prices` or `widget-data`, because both read the new objects. The deployed `widget-data` v1 (2026-11-16) and `fetch-prices` don't reference them, so nothing is broken now.

## 5. Remediation plan (least change: history only, no repo file changes)

Run from a clean checkout of `main`. The main checkout is on `codex/dashboard-product-review` and doesn't have `20261117000000`.

```sh
git -C apps/portfolio-tracker worktree add ../_worktrees/portfolio-tracker-migrate main
cp -R apps/portfolio-tracker/supabase/.temp apps/_worktrees/portfolio-tracker-migrate/supabase/
cd apps/_worktrees/portfolio-tracker-migrate
S="npx -y supabase@2"

$S migration list --linked                     # 0. must still show exactly the drift above
$S migration repair --linked --status reverted 20260904084020 20260904094044 20260904095127 20260904100000 20260904100014   # 1
$S migration repair --linked --status applied  20260904160000 20260904190000 20260904220000 20260905090000 20260905120000   # 2
$S migration list --linked                     # 3. only 20261117000000 local-only
$S db push --linked --skip-vault --dry-run     # 4. must list only 20261117000000
$S db push --linked --skip-vault               # 5.
$S functions deploy fetch-benchmark-history    # 6. only after step 5
git push origin main                           # 7. or re-run the check; it should go green
```

Then the branches, one at a time. Dry-run each first and apply it before its code ships:

- **app_admins.** `chore/admin-from-table` already contains main. From its worktree, run `db push --linked --skip-vault --dry-run`, then `db push --linked --skip-vault`. After that, merge and deploy the frontend.
- **watchlist.** `feat/android-widget` does **not** contain main. Rebase it onto main, after app_admins has been merged, then push the same way. Deploy `fetch-prices`, `widget-data` and the frontend after that. If you don't rebase first, the CLI refuses with "remote versions not found". That fails safely.

**End state:** prod history = repo files, 32 rows once all three are applied. Every remote version exists locally, so the GitHub integration check goes green and has nothing pending to apply.

**Rollback, per step:**
1. Re-insert the 5 rows from `~/Backups/portfolio-tracker-2026-11-17/prod-db/schema_migrations.sql` (grep those versions and run them with `db query --linked`).
2. Run `repair --status reverted` on the same 5 versions. Both repair steps change history rows only; they run no schema SQL.
3. Step 5: re-run the `daily-benchmark-history` line from `cron_jobs.sql` (`cron.schedule` by name replaces the job), then `repair --status reverted 20261117000000`.
4. Step 6: redeploy `fetch-benchmark-history` from `5b1503e`.
5. app_admins: recreate `assets_insert/update/delete` exactly as in `20260610000000`, then `drop function public.is_admin(); drop table public.app_admins;`, then repair reverted.
6. watchlist: `drop trigger price_cache_roll_baseline on public.price_cache; drop function public.price_cache_roll_baseline(); alter table public.price_cache drop column baseline_usd, drop column baseline_try; drop table public.watchlist_items;`, then repair reverted.

**Risks:**
- No managed backups: `backups list` shows 0 backups and PITR off, probably the Free plan. The local dump is the only restore point.
- Don't rename files to the remote timestamps (see top).
- Always run `--dry-run` first, and only from a checkout that contains every applied version.

## 6. Backup and dry run

**Backup** is in `~/Backups/portfolio-tracker-2026-11-17/prod-db/`. The folder is mode 700 and the files are 600.

| File | Contents |
|---|---|
| `roles.sql` | roles |
| `schema.sql` | user schemas |
| `schema_managed.sql` | auth, storage, supabase_migrations, cron |
| `data.sql` | data, COPY format |
| `schema_migrations.sql` | 29 history rows |
| `cron_jobs.sql`, `cron_jobs.csv` | 4 cron jobs |
| `dump.log` | dump log |

- Every dump exited 0 and every file is non-empty.
- `roles`, `schema` and `data` restored cleanly with `ON_ERROR_STOP`.
- `schema_managed` parses: 0 syntax errors. Its only errors are "already exists" against a stack that already has those schemas.
- The data dump leaves out vault (secrets), `supabase_migrations` and `cron`. That is why history and cron were saved separately. A real restore also needs the 2 vault secrets re-entered by hand.
- The local auth version is older than prod's, so a restore needs the 34 empty COPY blocks removed. One of them, `one_time_tokens`, has a column local doesn't. No rows are lost by removing them.

Row counts: transactions 548, holdings 63, assets 54, snapshots 237, intraday_snapshots 0, price_cache 54. Others: auth.users 2, vehicles 2, vehicle_cost_entries 60, vehicle_maintenance_items 30, benchmark_prices 5274, campaigns 720.

**Dry run** on a scratch stack (`project_id` pt-drift-scratch, ports 544xx), restored from that dump:
- `migration list` reproduced the prod drift exactly.
- The repair commands worked as expected.
- `db push` applied the three migrations in the staged order: main first, then app_admins, then watchlist. All three succeeded.

Checks after the dry run:
- **Row counts:** identical for all 25 tables, plus `app_admins` = 1 and `watchlist_items` = 0. Content hashes for every existing table are unchanged too.
- **Cron:** 4 jobs, same schedules, all active. Three commands are byte-identical. The benchmark command differs only by the added `X-Cron-Token` header.
- **app_admins:** 1 row, and it equals the sole assets owner.
- **Asset policies, admin:** `is_admin()` is true, and insert, update and delete all work.
- **Asset policies, other user:** `is_admin()` is false. They can read assets; update and delete hit 0 rows; insert is refused by RLS. They can't see or insert into `app_admins`.
- **Asset policies, anon:** can't execute `is_admin()`.
- **Watchlist:** the table exists with RLS and 4 policies, and an insert works with `user_id` taken from its default. The `price_cache_roll_baseline` trigger keeps the baseline on a same-day update and rolls it on the next day.

The stack was torn down with `stop --no-backup` (0 containers, 0 volumes left), and `/tmp` scratch files were deleted.
