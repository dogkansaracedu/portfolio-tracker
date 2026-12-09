-- Delete many transactions in one atomic call (Transactions page bulk delete).
--
-- Same rule as the single delete: each id is removed and the linked rows
-- under it (cash leg, destination side of a transfer pair) go with it through
-- the existing ON DELETE CASCADE on linked_tx_id. Deleting a linked row
-- directly removes only that row, exactly as a single delete does.
--
-- Returns every (asset, platform) the delete touched, cascaded rows included,
-- so the client recomputes those holding balances with the one balance rule it
-- already owns (src/lib/balance.ts) instead of a third copy of the type lists
-- here. The row-level triggers on transactions (audit log, snapshot rebuild
-- queue) fire per deleted row, cascaded ones too, as they do for single deletes.
--
-- Ids that do not exist or belong to someone else are skipped, not an error —
-- a row already gone (e.g. cascaded with its parent) is the desired end state.
--
-- SECURITY INVOKER + auth.uid() guard: RLS on transactions still applies to
-- the delete, and anon callers are rejected outright.

create or replace function public.delete_transactions(p_ids uuid[])
returns table (lens_asset_id uuid, lens_platform_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'delete_transactions: not authenticated';
  end if;
  if coalesce(cardinality(p_ids), 0) = 0 then
    return;
  end if;

  -- Collect the lenses (targets and everything that cascades from them)
  -- before deleting; the CTE snapshot is taken before the delete runs.
  return query
  with recursive doomed as (
    select t.id, t.asset_id, t.platform_id
    from public.transactions t
    where t.user_id = v_user_id
      and t.id = any (p_ids)
    union
    select c.id, c.asset_id, c.platform_id
    from public.transactions c
    join doomed d on c.linked_tx_id = d.id
    where c.user_id = v_user_id
  ),
  removed as (
    delete from public.transactions t
    where t.user_id = v_user_id
      and t.id = any (p_ids)
    returning t.id
  )
  select distinct d.asset_id, d.platform_id
  from doomed d;
end;
$$;

revoke execute on function public.delete_transactions(uuid[]) from public;
grant execute on function public.delete_transactions(uuid[]) to authenticated;
