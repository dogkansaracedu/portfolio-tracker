-- Stock exposure (ETF look-through), Component 20.
--
-- 1. `index_constituents`: the current member list + weight of each index we
--    look through (S&P 500, Nasdaq-100). Global (not per user), like
--    `benchmark_prices`: any signed-in user reads it; only the service-role
--    edge function `fetch-index-constituents` writes it.
-- 2. `replace_index_constituents`: swaps one index's whole set in a single
--    transaction, so a reader never sees a half-written mix.
-- 3. `assets.tracks_index`: which index an ETF asset tracks (null = not an
--    index tracker; the asset counts as a plain stock).
-- 4. A weekly cron that refreshes both lists (Saturday 02:00 UTC — after the
--    Friday US close, once the issuer files are out).

CREATE TABLE public.index_constituents (
  index_code text NOT NULL CHECK (index_code IN ('sp500', 'ndx100')),
  ticker     text NOT NULL,
  name       text NOT NULL,
  weight     numeric NOT NULL CHECK (weight > 0 AND weight <= 1),
  as_of      date NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (index_code, ticker)
);

ALTER TABLE public.index_constituents ENABLE ROW LEVEL SECURITY;

CREATE POLICY index_constituents_select
  ON public.index_constituents FOR SELECT TO authenticated USING (true);

CREATE FUNCTION public.replace_index_constituents(
  p_index_code text,
  p_as_of date,
  p_rows jsonb
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted integer;
BEGIN
  DELETE FROM public.index_constituents WHERE index_code = p_index_code;

  INSERT INTO public.index_constituents (index_code, ticker, name, weight, as_of)
  SELECT p_index_code, r->>'ticker', r->>'name', (r->>'weight')::numeric, p_as_of
  FROM jsonb_array_elements(p_rows) AS r;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.replace_index_constituents(text, date, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.replace_index_constituents(text, date, jsonb)
  TO service_role;

ALTER TABLE public.assets
  ADD COLUMN tracks_index text NULL
  CHECK (tracks_index IN ('sp500', 'ndx100'));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'weekly-index-constituents') THEN
    PERFORM cron.unschedule('weekly-index-constituents');
  END IF;
END $$;

SELECT cron.schedule(
  'weekly-index-constituents',
  '0 2 * * 6', -- Saturday 02:00 UTC
  $cron$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'functions_url') || '/fetch-index-constituents',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-Cron-Token', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_token')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $cron$
);
