-- Interest positions (Component 16): optional automatic daily booking.
--
-- A position may now book its interest every day, server-side, as a normal
-- `interest` transaction on its asset+platform. The row dated D is the interest
-- on that holding's balance at the end of D-1 (computed from transactions), so
-- booked rows compound. The arithmetic lives in the pure planner
-- supabase/functions/_shared/interest-accrual.ts; the `book-daily-interest`
-- edge function plans each position and calls `book_daily_interest` below to
-- write the result atomically.
--
-- A position with auto_book = false is unchanged: a note that writes nothing.
--
-- Deploy order: this migration first (columns + RPC + cron), then deploy
-- `book-daily-interest`. Until the function exists the 21:10 UTC cron call
-- just 404s, harmlessly.

-- ─── 1. Columns ─────────────────────────────────────────────────────
-- All three are metadata-only adds (nullable, or a constant default), so the
-- lock on interest_positions is brief. Every existing row gets auto_book =
-- false, which the new CHECK and index both ignore.
alter table public.interest_positions
  add column auto_book        boolean not null default false,
  add column withholding_rate numeric,
  add column last_booked_on   date;

comment on column public.interest_positions.auto_book is
  'When true, book-daily-interest books one interest transaction per home day on this asset+platform (Component 16).';
comment on column public.interest_positions.withholding_rate is
  'Fraction 0-1 withheld at source from each day''s gross interest (0.175 = 17.5%). NULL = 0.';
comment on column public.interest_positions.last_booked_on is
  'Last home day the auto-booking processed (booked, nothing due, or already booked by hand). Written only by book_daily_interest.';

alter table public.interest_positions
  add constraint interest_positions_withholding_rate_range
    check (withholding_rate is null or (withholding_rate >= 0 and withholding_rate <= 1)),
  add constraint interest_positions_auto_book_needs_rate
    check (not auto_book or (apr is not null and apr > 0));

-- At most one open auto-booking position per asset+platform: two would book
-- the same balance twice. The form checks first and explains; this is the
-- backstop (unique violation 23505).
create unique index interest_positions_one_auto_book
  on public.interest_positions (user_id, asset_id, platform_id)
  where auto_book and not is_closed;

comment on table public.interest_positions is
  'Per-user notes on assets committed to earn a return (Component 16). Informational unless auto_book is on: then book-daily-interest writes one interest transaction per day on the asset+platform holding balance. Status is derived from expires_at at read time, never stored.';

-- ─── 2. The atomic writer ───────────────────────────────────────────
-- One call per position per run: insert the planned rows, recompute the
-- holding balance, and advance last_booked_on — all or nothing.
--
-- Guards:
--   * the position row is locked FOR UPDATE and last_booked_on must still be
--     what the planner read (optimistic check), so two overlapping runs can't
--     both book the same days;
--   * no inserted day may already have a daily-interest row ('Günlük faiz%')
--     on that asset+platform — the hand-entered history included;
--   * user/asset/platform come from the position, never from the payload.
--
-- SECURITY INVOKER and executable by service_role only: the edge function
-- calls it with the service key after checking the cron token. anon and
-- authenticated cannot execute it, so no signed-in user can book interest,
-- for themselves or anyone else, through this door.
create function public.book_daily_interest(
  p_position_id            uuid,
  p_expected_last_booked_on date,
  p_new_last_booked_on      date,
  p_rows                    jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_pos      public.interest_positions%rowtype;
  v_rows     jsonb := coalesce(p_rows, '[]'::jsonb);
  v_inserted integer;
begin
  if jsonb_typeof(v_rows) <> 'array' then
    raise exception 'book_daily_interest: p_rows must be a JSON array';
  end if;

  select * into v_pos
  from public.interest_positions
  where id = p_position_id
  for update;

  if not found then
    raise exception 'book_daily_interest: position % not found', p_position_id;
  end if;
  if not v_pos.auto_book or v_pos.is_closed then
    raise exception 'book_daily_interest: position % is not auto-booking', p_position_id;
  end if;
  if v_pos.last_booked_on is distinct from p_expected_last_booked_on then
    raise exception 'book_daily_interest: position % moved (last_booked_on %, expected %)',
      p_position_id, v_pos.last_booked_on, p_expected_last_booked_on;
  end if;
  if p_new_last_booked_on is null
     or (p_expected_last_booked_on is not null and p_new_last_booked_on <= p_expected_last_booked_on) then
    raise exception 'book_daily_interest: last_booked_on must move forward';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_rows) r
    where (r->>'amount')::numeric <= 0
       or ((r->>'date')::timestamptz at time zone 'UTC')::date > p_new_last_booked_on
       or coalesce(r->>'notes', '') not like 'Günlük faiz%'
  ) then
    raise exception 'book_daily_interest: invalid row in payload';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_rows) r
    join public.transactions t
      on t.user_id = v_pos.user_id
     and t.asset_id = v_pos.asset_id
     and t.platform_id = v_pos.platform_id
     and t.type = 'interest'
     and t.notes like 'Günlük faiz%'
     and (t.date at time zone 'UTC')::date = ((r->>'date')::timestamptz at time zone 'UTC')::date
  ) then
    raise exception 'book_daily_interest: position % already has a daily-interest row on a planned day',
      p_position_id;
  end if;

  insert into public.transactions (
    user_id, asset_id, platform_id, type, date, amount,
    unit_price, price_currency, total_cost, fee, notes
  )
  select
    v_pos.user_id, v_pos.asset_id, v_pos.platform_id, 'interest'::public.transaction_type,
    (r->>'date')::timestamptz,
    (r->>'amount')::numeric,
    (r->>'unit_price')::numeric,
    r->>'price_currency',
    (r->>'total_cost')::numeric,
    0,
    r->>'notes'
  from jsonb_array_elements(v_rows) r;

  get diagnostics v_inserted = row_count;

  -- Same rule as src/lib/balance.ts (ADD_TYPES / SUBTRACT_TYPES in
  -- src/lib/constants/transaction-types.ts, tax included).
  insert into public.holdings (user_id, asset_id, platform_id, balance, updated_at)
  select
    v_pos.user_id, v_pos.asset_id, v_pos.platform_id,
    coalesce(sum(
      case
        when t.type in ('buy', 'transfer_in', 'dividend', 'interest', 'cash_credit') then t.amount
        when t.type in ('sell', 'transfer_out', 'fee', 'tax', 'cash_debit') then -t.amount
        else 0
      end
    ), 0),
    now()
  from public.transactions t
  where t.user_id = v_pos.user_id
    and t.asset_id = v_pos.asset_id
    and t.platform_id = v_pos.platform_id
  on conflict (user_id, asset_id, platform_id)
  do update set balance = excluded.balance, updated_at = now();

  update public.interest_positions
  set last_booked_on = p_new_last_booked_on
  where id = p_position_id;

  return v_inserted;
end;
$$;

comment on function public.book_daily_interest(uuid, date, date, jsonb) is
  'Atomic writer for book-daily-interest (Component 16): inserts planned daily interest rows, recomputes the holding, advances last_booked_on. service_role only.';

revoke execute on function public.book_daily_interest(uuid, date, date, jsonb) from public, anon, authenticated;
grant  execute on function public.book_daily_interest(uuid, date, date, jsonb) to service_role;

-- ─── 3. Schedule ────────────────────────────────────────────────────
-- 00:10 Europe/Istanbul (UTC+3, no DST) = 21:10 UTC: the first minutes of the
-- new home day, so yesterday's closing balance is final, and well before that
-- day's 23:55 end-of-day snapshot. Same Vault secrets and X-Cron-Token header
-- as the other jobs. A missed run is caught up by the next one.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'daily-interest-booking') then
    perform cron.unschedule('daily-interest-booking');
  end if;
end $$;

select cron.schedule(
  'daily-interest-booking',
  '10 21 * * *', -- 00:10 Europe/Istanbul
  $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'functions_url') || '/book-daily-interest',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cron-Token', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);
