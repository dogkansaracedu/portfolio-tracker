-- Audit log: every insert, update and delete on the user-entered ledgers
-- (transactions, interest_positions) is recorded with the row before and
-- after the change, when it happened and who did it. Written only by the
-- trigger; nobody can edit or delete it from the app.
--
-- Why: a past edit silently turned two buys into a different asset and
-- nothing recorded when or how. Holdings are derived from transactions, so
-- they are not audited.

-- 1. The log.
create table public.audit_log (
  id          bigint generated always as identity primary key,
  changed_at  timestamptz not null default now(),
  table_name  text not null,
  op          text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  row_id      uuid not null,
  -- Owner of the changed row. No FK: entries must outlive the row and
  -- survive the owner's own cascade delete.
  user_id     uuid,
  -- Who made the change: the signed-in user (null for SQL / service role),
  -- the request role (authenticated, service_role) or the database role,
  -- and the client's application_name when it sets one.
  actor_id    uuid,
  actor_role  text,
  client      text,
  old_row     jsonb,
  new_row     jsonb
);

comment on table public.audit_log is
  'Append-only history of transactions and interest_positions changes (row before/after, when, who). Written only by audit_row_change(); owners can read their own entries, nobody can write.';

create index idx_audit_log_user_changed on public.audit_log (user_id, changed_at desc);
create index idx_audit_log_row on public.audit_log (table_name, row_id);

alter table public.audit_log enable row level security;

create policy audit_log_select on public.audit_log
  for select to authenticated using ((select auth.uid()) = user_id);

-- Read-only from the API: no write policies, and no write grants either.
revoke all on table public.audit_log from anon, authenticated;
grant select on table public.audit_log to authenticated;

-- 2. The trigger function. SECURITY DEFINER so it can write the log even
--    though callers have no write access to it.
create function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  o jsonb;
  n jsonb;
  claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  if tg_op in ('UPDATE', 'DELETE') then o := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then n := to_jsonb(new); end if;

  -- An update that changes nothing is not history.
  if tg_op = 'UPDATE' and o = n then
    return null;
  end if;

  insert into public.audit_log
    (table_name, op, row_id, user_id, actor_id, actor_role, client, old_row, new_row)
  values (
    tg_table_name,
    tg_op,
    (coalesce(n, o) ->> 'id')::uuid,
    (coalesce(n, o) ->> 'user_id')::uuid,
    auth.uid(),
    coalesce(claims ->> 'role', session_user),
    nullif(current_setting('application_name', true), ''),
    o,
    n
  );
  return null;
end;
$$;

revoke execute on function public.audit_row_change() from public, anon, authenticated;

-- 3. Wire it to the ledgers.
create trigger audit_transactions
  after insert or update or delete on public.transactions
  for each row execute function public.audit_row_change();

create trigger audit_interest_positions
  after insert or update or delete on public.interest_positions
  for each row execute function public.audit_row_change();
