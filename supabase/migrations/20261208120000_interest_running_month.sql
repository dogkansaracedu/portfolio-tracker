-- Interest auto-booking (Component 16): the current month is booked as it
-- runs. Each month is still ONE `interest` row, but the row now exists from
-- the month's second day on: every daily run rewrites it with the month so far
-- (through yesterday, dated its last accrued day), and the first run of the
-- next month writes it one last time, dated the month's last day.
--
-- To find the row to rewrite, a row written by the auto-booking now carries
-- the position that wrote it. The position's RUNNING row is the one linked to
-- it and dated after its last_booked_on; rows on or before last_booked_on are
-- settled and never touched again.
--
-- Deploy order: this migration first (column + RPC), then deploy
-- `book-daily-interest`. The old function keeps working against the new RPC
-- in the meantime (it only sends completed months).

-- ─── 1. Link column ─────────────────────────────────────────────────
-- Nullable add with no default: metadata only. Deleting a position keeps the
-- rows it booked (Component 16) and only drops the link.
alter table public.transactions
  add column interest_position_id uuid
    references public.interest_positions (id) on delete set null;

comment on column public.transactions.interest_position_id is
  'The interest position whose automatic booking wrote this row (Component 16). Null for every other row.';

create index idx_transactions_interest_position
  on public.transactions (interest_position_id)
  where interest_position_id is not null;

comment on column public.interest_positions.auto_book is
  'When true, book-daily-interest calculates interest daily and keeps one interest transaction per month on this asset+platform (Component 16).';
comment on column public.interest_positions.last_booked_on is
  'Last day of the last completed month the auto-booking settled. The current month''s running row is dated after it. Written only by book_daily_interest.';

-- ─── 2. The atomic writer ───────────────────────────────────────────
-- One call per position per run: write the planned month rows over the
-- position's running row, recompute the holding balance, and move
-- last_booked_on past completed months — all or nothing.
--
-- A planned row replaces the running row of the same month when there is one
-- (an UPDATE, skipped when nothing changed, so a quiet day adds no audit
-- entry); otherwise it is inserted. A running row no planned row claims (its
-- month's net dropped to zero) is deleted.
--
-- Guards:
--   * the position row is locked FOR UPDATE and last_booked_on must still be
--     what the planner read (optimistic check), so two overlapping runs can't
--     both write;
--   * last_booked_on never moves backward;
--   * every row is dated after the old last_booked_on (settled months are
--     never rewritten), and at most one row (the running month's) is dated
--     after the new one;
--   * no planned day may already have a daily-interest row ('Günlük faiz%')
--     on that asset+platform, other than the position's own running row;
--   * user/asset/platform come from the position, never from the payload.
--
-- SECURITY INVOKER and executable by service_role only, as before.
create or replace function public.book_daily_interest(
  p_position_id             uuid,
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
  v_row      jsonb;
  v_day      date;
  v_existing uuid;
  v_kept     uuid[] := '{}';
  v_written  integer := 0;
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
  if p_expected_last_booked_on is not null
     and (p_new_last_booked_on is null or p_new_last_booked_on < p_expected_last_booked_on) then
    raise exception 'book_daily_interest: last_booked_on must not move backward';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_rows) r
    where (r->>'amount')::numeric <= 0
       or coalesce(r->>'notes', '') not like 'Günlük faiz%'
       or ((r->>'date')::timestamptz at time zone 'UTC')::date <= coalesce(p_expected_last_booked_on, '-infinity'::date)
  ) then
    raise exception 'book_daily_interest: invalid row in payload';
  end if;
  if (
    select count(*)
    from jsonb_array_elements(v_rows) r
    where ((r->>'date')::timestamptz at time zone 'UTC')::date > coalesce(p_new_last_booked_on, '-infinity'::date)
  ) > 1 then
    raise exception 'book_daily_interest: more than one running row in payload';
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
    where not (
      t.interest_position_id is not distinct from p_position_id
      and (t.date at time zone 'UTC')::date > coalesce(p_expected_last_booked_on, '-infinity'::date)
    )
  ) then
    raise exception 'book_daily_interest: position % already has a daily-interest row on a planned day',
      p_position_id;
  end if;

  for v_row in select value from jsonb_array_elements(v_rows) loop
    v_day := ((v_row->>'date')::timestamptz at time zone 'UTC')::date;

    -- The position's running row for this row's month, if any.
    select t.id into v_existing
    from public.transactions t
    where t.interest_position_id = p_position_id
      and (t.date at time zone 'UTC')::date > coalesce(p_expected_last_booked_on, '-infinity'::date)
      and date_trunc('month', t.date at time zone 'UTC') = date_trunc('month', v_day::timestamp)
      and not (t.id = any (v_kept))
    order by t.date desc
    limit 1;

    if v_existing is not null then
      update public.transactions t
      set date           = (v_row->>'date')::timestamptz,
          amount         = (v_row->>'amount')::numeric,
          unit_price     = (v_row->>'unit_price')::numeric,
          price_currency = v_row->>'price_currency',
          total_cost     = (v_row->>'total_cost')::numeric,
          notes          = v_row->>'notes'
      where t.id = v_existing
        and (t.date, t.amount, t.unit_price, t.price_currency, t.total_cost, t.notes)
            is distinct from (
              (v_row->>'date')::timestamptz,
              (v_row->>'amount')::numeric,
              (v_row->>'unit_price')::numeric,
              v_row->>'price_currency',
              (v_row->>'total_cost')::numeric,
              v_row->>'notes'
            );
    else
      insert into public.transactions (
        user_id, asset_id, platform_id, type, date, amount,
        unit_price, price_currency, total_cost, fee, notes, interest_position_id
      ) values (
        v_pos.user_id, v_pos.asset_id, v_pos.platform_id, 'interest'::public.transaction_type,
        (v_row->>'date')::timestamptz,
        (v_row->>'amount')::numeric,
        (v_row->>'unit_price')::numeric,
        v_row->>'price_currency',
        (v_row->>'total_cost')::numeric,
        0,
        v_row->>'notes',
        p_position_id
      )
      returning id into v_existing;
    end if;

    v_kept := v_kept || v_existing;
    v_written := v_written + 1;
  end loop;

  -- A running row no planned row claimed: its month has nothing due any more.
  delete from public.transactions t
  where t.interest_position_id = p_position_id
    and (t.date at time zone 'UTC')::date > coalesce(p_expected_last_booked_on, '-infinity'::date)
    and not (t.id = any (v_kept));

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
  where id = p_position_id
    and last_booked_on is distinct from p_new_last_booked_on;

  return v_written;
end;
$$;

comment on function public.book_daily_interest(uuid, date, date, jsonb) is
  'Atomic writer for book-daily-interest (Component 16): writes the planned month rows over the position''s running row, recomputes the holding, moves last_booked_on past completed months. service_role only.';

-- create or replace keeps the existing grants; restated so this file stands alone.
revoke execute on function public.book_daily_interest(uuid, date, date, jsonb) from public, anon, authenticated;
grant  execute on function public.book_daily_interest(uuid, date, date, jsonb) to service_role;
