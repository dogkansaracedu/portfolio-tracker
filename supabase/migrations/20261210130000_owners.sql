-- Owners (Component 22): the people inside one login's data. An account is a
-- platform + its owner; the app shows each owner on their own, or everyone
-- merged (the household view). With fewer than two owners nothing changes.
--
-- Structure only, additive and nullable: the live app on main shares this
-- database and must keep working before and after. No seed data here.
--
-- Cross-user safety: every owner reference is a composite FK on
-- (owner_id, user_id) → owners(id, user_id), so a row can only point at an
-- owner of the same user (an FK check bypasses RLS on the parent).
-- `ON DELETE SET NULL (owner_id)` (PG15+) clears only the owner column when an
-- owner is deleted; user_id stays.

CREATE TABLE public.owners (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  short_label text NOT NULL CHECK (char_length(btrim(short_label)) BETWEEN 1 AND 3),
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name),
  -- Target of the composite FKs below.
  UNIQUE (id, user_id)
);

COMMENT ON TABLE public.owners IS
  'People inside one user''s portfolio. A platform belongs to at most one owner; the household view merges all.';

ALTER TABLE public.owners ENABLE ROW LEVEL SECURITY;

CREATE POLICY owners_select ON public.owners FOR SELECT USING ((SELECT auth.uid()) = user_id);
CREATE POLICY owners_insert ON public.owners FOR INSERT WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY owners_update ON public.owners FOR UPDATE USING ((SELECT auth.uid()) = user_id);
CREATE POLICY owners_delete ON public.owners FOR DELETE USING ((SELECT auth.uid()) = user_id);

-- ─── platforms: owner + plain display name ─────────────────────────
-- `name` stays the unique key used by snapshots, lookups and imports; it is
-- never renamed. `display_name` is the plain institution name an owner view
-- shows (null → `name`).

ALTER TABLE public.platforms
  ADD COLUMN owner_id     uuid,
  ADD COLUMN display_name text CHECK (display_name IS NULL OR char_length(btrim(display_name)) BETWEEN 1 AND 60);

ALTER TABLE public.platforms
  ADD CONSTRAINT platforms_owner_fk
  FOREIGN KEY (owner_id, user_id) REFERENCES public.owners (id, user_id)
  ON DELETE SET NULL (owner_id);

CREATE INDEX idx_platforms_owner_id ON public.platforms (owner_id);

-- ─── foreign_income_reconciliations: tax is per person ─────────────
-- Null = saved before owners existed (or a single-owner account).

ALTER TABLE public.foreign_income_reconciliations
  ADD COLUMN owner_id uuid;

ALTER TABLE public.foreign_income_reconciliations
  ADD CONSTRAINT foreign_income_reconciliations_owner_fk
  FOREIGN KEY (owner_id, user_id) REFERENCES public.owners (id, user_id)
  ON DELETE SET NULL (owner_id);

CREATE INDEX foreign_income_reconciliations_owner_idx
  ON public.foreign_income_reconciliations (owner_id);

-- ─── intraday_snapshots: per-platform totals ───────────────────────
-- `{ [platform name]: { usd, try } }`, written by the hourly job so an owner
-- view can derive its own intraday totals. Null on rows written before this;
-- owner views drop those rows, the household view ignores the column.

ALTER TABLE public.intraday_snapshots
  ADD COLUMN by_platform jsonb;
