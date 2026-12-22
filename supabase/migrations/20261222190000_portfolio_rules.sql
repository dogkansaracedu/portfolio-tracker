-- Targets and limits (Component 24): the owner's own diversification rules.
--
-- Structure only, additive and nullable: the live app shares this database and
-- must keep working before and after. No values here: the numbers a person
-- picks are personal data and live only in their rows.

-- ─── portfolio_rules: one percentage per rule ──────────────────────
-- kind            key
-- class_target    an asset class
-- platform_limit  a platform kind; applies to each institution of that kind
-- issuer_limit    'single' (a token or fund issuer) or 'etf' (an ETF provider)
-- country_limit   ISO 3166-1 alpha-2; all institutions there together

CREATE TABLE public.portfolio_rules (
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind       text NOT NULL,
  key        text NOT NULL,
  pct        smallint NOT NULL CHECK (pct BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, key),
  CONSTRAINT portfolio_rules_key_check CHECK (
    CASE kind
      WHEN 'class_target'   THEN key IN ('stock', 'cash', 'gold', 'crypto', 'other')
      WHEN 'platform_limit' THEN key IN ('bank', 'broker', 'exchange', 'home')
      WHEN 'issuer_limit'   THEN key IN ('single', 'etf')
      WHEN 'country_limit'  THEN key ~ '^[A-Z]{2}$'
      ELSE false
    END
  )
);

COMMENT ON TABLE public.portfolio_rules IS
  'Target shares per asset class and maximum shares per institution, issuer and country, in whole percent of the household total. No row = no rule.';

ALTER TABLE public.portfolio_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY portfolio_rules_select ON public.portfolio_rules
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY portfolio_rules_insert ON public.portfolio_rules
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY portfolio_rules_update ON public.portfolio_rules
  FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY portfolio_rules_delete ON public.portfolio_rules
  FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.portfolio_rules FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.portfolio_rules TO authenticated;
GRANT ALL ON TABLE public.portfolio_rules TO service_role;

-- ─── what a holding depends on ─────────────────────────────────────

ALTER TABLE public.platforms
  ADD COLUMN kind    text CHECK (kind IN ('bank', 'broker', 'exchange', 'home')),
  ADD COLUMN country text CHECK (country ~ '^[A-Z]{2}$');

COMMENT ON COLUMN public.platforms.kind IS
  'Which platform_limit applies: bank (bank or major broker), broker (local broker or fintech), exchange (crypto exchange), home. Null = no limit.';
COMMENT ON COLUMN public.platforms.country IS
  'Country whose rules the institution is under. Null at home or when unknown.';

ALTER TABLE public.assets
  ADD COLUMN issuer text CHECK (char_length(btrim(issuer)) BETWEEN 1 AND 60);

COMMENT ON COLUMN public.assets.issuer IS
  'Who must stay solvent for the asset to keep its value: the token or fund issuer, or the ETF provider. Null for plain stocks, coins and cash.';
