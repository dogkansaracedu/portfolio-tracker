-- Automatic snapshot rebuild after a backdated transaction write.
--
-- A transaction inserted, edited or deleted with a date before today changes
-- every daily snapshot from that day on. Until now only the Settings backfill
-- button rebuilt them, so a backdated withdrawal read as a market loss in
-- "Today", the 1D headline and the charts until someone pressed it.
--
-- Flow: a trigger on transactions records, per user, the earliest affected
-- day in snapshot_rebuild_queue. Every 5 minutes a cron job calls
-- backfill-snapshots (X-Cron-Token) when the queue is non-empty; the function
-- claims rows that have been quiet for 2 minutes (so a burst of edits or a
-- bulk import becomes one rebuild), rewrites the user's existing snapshots
-- from that day through yesterday, and deletes the row only on success.

-- 1. The queue: at most one pending rebuild per user.
create table public.snapshot_rebuild_queue (
  -- No FK to auth.users: the trigger fires while a user's transactions are
  -- cascade-deleted with the user, and a FK would then block the delete. An
  -- orphan row is harmless (the rebuild finds no transactions and clears it).
  user_id          uuid primary key,
  -- Earliest calendar day (UTC day of transactions.date, the same bucketing
  -- the rebuild replays with) whose snapshot is stale.
  from_date        date not null,
  -- Last write that touched the queue row; the quiet period counts from here,
  -- and a rebuild only clears the row if this has not moved since its claim.
  requested_at     timestamptz not null default now(),
  attempts         integer not null default 0,
  last_attempt_at  timestamptz,
  last_error       text
);

comment on table public.snapshot_rebuild_queue is
  'Pending automatic snapshot rebuilds, one per user (earliest stale day). Written by the transactions trigger, drained by backfill-snapshots via the snapshot-rebuild cron. Not exposed to the API.';

alter table public.snapshot_rebuild_queue enable row level security;
-- No policies: only the trigger (security definer) and the service role touch it.
revoke all on table public.snapshot_rebuild_queue from anon, authenticated;

-- 2. Enqueue on every transactions write dated before today (home timezone).
--    A write dated today needs nothing: today's row is the client's live
--    trailing snapshot until the 23:55 job freezes it.
create function public.enqueue_snapshot_rebuild()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Home timezone literal: keep in sync with HOME_TIMEZONE (see
  -- docs/engineering-notes.md, "The home timezone is defined in …").
  home_today date := (now() at time zone 'Europe/Istanbul')::date;
  from_day   date;
  owner_id   uuid;
begin
  if tg_op = 'INSERT' then
    from_day := (new.date at time zone 'UTC')::date;
    owner_id := new.user_id;
  elsif tg_op = 'DELETE' then
    from_day := (old.date at time zone 'UTC')::date;
    owner_id := old.user_id;
  else
    -- Snapshots depend only on these columns; a notes-only edit is not stale.
    if (old.user_id, old.date, old.type, old.amount, old.asset_id, old.platform_id)
       is not distinct from
       (new.user_id, new.date, new.type, new.amount, new.asset_id, new.platform_id) then
      return null;
    end if;
    from_day := least((old.date at time zone 'UTC')::date, (new.date at time zone 'UTC')::date);
    owner_id := new.user_id;
  end if;

  if from_day >= home_today then
    return null;
  end if;

  insert into public.snapshot_rebuild_queue as q (user_id, from_date, requested_at)
  values (owner_id, from_day, now())
  on conflict (user_id) do update
    set from_date    = least(q.from_date, excluded.from_date),
        requested_at = excluded.requested_at,
        attempts     = 0,
        last_error   = null;
        -- last_attempt_at is kept on purpose: it stops a second rebuild from
        -- starting while one claimed less than 10 minutes ago may still run.
  return null;
end;
$$;

revoke execute on function public.enqueue_snapshot_rebuild() from public, anon, authenticated;

create trigger enqueue_snapshot_rebuild
  after insert or update or delete on public.transactions
  for each row execute function public.enqueue_snapshot_rebuild();

-- 3. Claim the rows that are due. One statement, so two overlapping calls
--    cannot claim the same row (the second re-checks last_attempt_at after
--    the first commits). A claim counts as an attempt; after 5 failed
--    attempts the row stays for inspection until the next write resets it.
create function public.claim_snapshot_rebuilds()
returns table (user_id uuid, from_date date, requested_at timestamptz)
language sql
set search_path = ''
as $$
  update public.snapshot_rebuild_queue q
     set attempts = q.attempts + 1,
         last_attempt_at = now()
   where q.requested_at <= now() - interval '2 minutes'
     and q.attempts < 5
     and (q.last_attempt_at is null or q.last_attempt_at <= now() - interval '10 minutes')
  returning q.user_id, q.from_date, q.requested_at;
$$;

-- 4. Finish a claimed rebuild. Success deletes the row only if no write has
--    re-queued it since the claim (requested_at unchanged); otherwise the row
--    stays and the next tick rebuilds again with the newer data. Failure keeps
--    the row for a retry and records why.
create function public.finish_snapshot_rebuild(
  p_user_id      uuid,
  p_requested_at timestamptz,
  p_error        text
)
returns void
language sql
set search_path = ''
as $$
  delete from public.snapshot_rebuild_queue
   where p_error is null
     and user_id = p_user_id
     and requested_at = p_requested_at;
  update public.snapshot_rebuild_queue
     set last_error = p_error
   where p_error is not null
     and user_id = p_user_id;
$$;

revoke execute on function public.claim_snapshot_rebuilds() from public, anon, authenticated;
revoke execute on function public.finish_snapshot_rebuild(uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.claim_snapshot_rebuilds() to service_role;
grant execute on function public.finish_snapshot_rebuild(uuid, timestamptz, text) to service_role;

-- 5. Drain the queue every 5 minutes. The call is skipped while nothing is
--    queued; the quiet period and in-flight guard live in the claim above.
select cron.schedule(
  'snapshot-rebuild',
  '*/5 * * * *',
  $cron$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'functions_url') || '/backfill-snapshots',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cron-Token', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  )
  where exists (select 1 from public.snapshot_rebuild_queue where attempts < 5);
  $cron$
);
