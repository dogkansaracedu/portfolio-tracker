-- Recent prices per cache key, for the small line beside a watched asset.
--
-- `price_cache` keeps only the latest price. Whenever it is written, the first
-- price of each half hour is also kept here, whatever source it came from, and
-- what is older than a day is dropped. No extra price requests, about 50 rows
-- per key. Kept out of `price_cache`: the open app re-reads that whole table
-- every few seconds.

CREATE TABLE public.price_points (
  ticker    text NOT NULL,
  at        timestamptz NOT NULL,
  price_usd numeric,
  price_try numeric,
  PRIMARY KEY (ticker, at)
);

COMMENT ON TABLE public.price_points IS
  'First price of each half hour per price_cache key, last ~25 hours. Written by a trigger on price_cache only.';

ALTER TABLE public.price_points ENABLE ROW LEVEL SECURITY;

-- Market prices, readable like price_cache; nobody writes them directly.
CREATE POLICY price_points_select
  ON public.price_points FOR SELECT TO authenticated USING (true);
REVOKE ALL ON public.price_points FROM anon, authenticated;
GRANT SELECT ON public.price_points TO authenticated;

CREATE FUNCTION public.price_cache_keep_point()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.updated_at IS NULL OR (NEW.price_usd IS NULL AND NEW.price_try IS NULL) THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.price_points (ticker, at, price_usd, price_try)
  VALUES (
    NEW.ticker,
    to_timestamp(floor(extract(epoch FROM NEW.updated_at) / 1800) * 1800),
    NEW.price_usd,
    NEW.price_try
  )
  ON CONFLICT (ticker, at) DO NOTHING;
  IF FOUND THEN
    DELETE FROM public.price_points
    WHERE ticker = NEW.ticker AND at < NEW.updated_at - interval '25 hours';
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.price_cache_keep_point() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER price_cache_keep_point
  AFTER INSERT OR UPDATE ON public.price_cache
  FOR EACH ROW EXECUTE FUNCTION public.price_cache_keep_point();
