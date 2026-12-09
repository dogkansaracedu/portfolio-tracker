-- bulk_insert_transactions: optional funding asset for a buy's cash leg.
--
-- Supersedes the body in 20260524000000_bulk_insert_transactions.sql.
-- A row may now carry `funding_asset_id`: the asset a funded buy's
-- cash_debit sits on — a settlement stablecoin (USDT) on the funding
-- platform, as the single-entry form already allows. Absent → the
-- price-currency fiat, exactly as before, so the bulk-import grid (which
-- never sends it) is unchanged. The Claude connector sends it.
-- Guards: buys with a funding platform only, USD-priced only, crypto asset
-- only (which coins count as settlement stablecoins is decided in the app:
-- SETTLEMENT_STABLECOIN_TICKERS).
--
-- Also brings the balance recompute in line with SUBTRACT_TYPES: `tax`
-- now subtracts (the old copy missed it, leaving bulk-inserted tax rows'
-- holdings too high until a later single write recalculated them).
--
-- SECURITY INVOKER + auth.uid() guard, unchanged: RLS on
-- transactions/holdings still applies to every insert below.

CREATE OR REPLACE FUNCTION public.bulk_insert_transactions(p_rows jsonb)
RETURNS TABLE(row_index int, tx_id uuid)
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_row jsonb;
  v_tx_id uuid;
  v_idx int := -1;

  -- Per-row scratch
  v_asset_id          uuid;
  v_platform_id       uuid;
  v_type              public.transaction_type;
  v_date              timestamptz;
  v_amount            numeric;
  v_unit_price        numeric;
  v_price_currency    text;
  v_total_cost        numeric;
  v_fee               numeric;
  v_fee_currency      text;
  v_related_asset_id  uuid;
  v_notes             text;
  v_funding_platform_id uuid;
  v_funding_asset_id  uuid;

  -- Cash-side scratch
  v_needs_child       boolean;
  v_cash_asset_id     uuid;
  v_cash_type         public.transaction_type;
  v_cash_platform_id  uuid;
  v_same_currency_fee boolean;
  v_fee_for_cash      numeric;
  v_cash_amount       numeric;

  -- Lens-tracking ((asset_id, platform_id) pairs to recompute at the end)
  v_lens text;
  v_lenses text[] := '{}';
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'must be authenticated';
  END IF;

  -- ── Phase 1 + 2: insert parents (and cash children where required) ──
  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    v_idx := v_idx + 1;

    v_asset_id           := (v_row->>'asset_id')::uuid;
    v_platform_id        := (v_row->>'platform_id')::uuid;
    v_type               := (v_row->>'type')::public.transaction_type;
    v_date               := (v_row->>'date')::timestamptz;
    v_amount             := (v_row->>'amount')::numeric;
    v_unit_price         := (v_row->>'unit_price')::numeric;
    v_price_currency     := COALESCE(v_row->>'price_currency', 'USD');
    v_total_cost         := (v_row->>'total_cost')::numeric;
    v_fee                := COALESCE((v_row->>'fee')::numeric, 0);
    v_fee_currency       := NULLIF(v_row->>'fee_currency', '');
    v_related_asset_id   := NULLIF(v_row->>'related_asset_id', '')::uuid;
    v_notes              := NULLIF(v_row->>'notes', '');
    v_funding_platform_id:= NULLIF(v_row->>'funding_platform_id', '')::uuid;
    v_funding_asset_id   := NULLIF(v_row->>'funding_asset_id', '')::uuid;

    -- The RPC never inserts cash rows from the client payload directly —
    -- it always derives them from the parent type. Reject any attempt to
    -- pass cash_credit/cash_debit so the cash-pairing invariant stays
    -- single-sourced.
    IF v_type IN ('cash_credit', 'cash_debit') THEN
      RAISE EXCEPTION
        'bulk_insert_transactions does not accept cash rows directly (row %)', v_idx;
    END IF;

    IF v_funding_asset_id IS NOT NULL THEN
      IF v_type <> 'buy' OR v_funding_platform_id IS NULL THEN
        RAISE EXCEPTION
          'funding_asset_id needs a buy with a funding platform (row %)', v_idx;
      END IF;
      IF v_price_currency <> 'USD' THEN
        RAISE EXCEPTION
          'a stablecoin can only fund a USD-priced buy (row %)', v_idx;
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.assets
        WHERE id = v_funding_asset_id AND category = 'crypto'
      ) THEN
        RAISE EXCEPTION
          'funding asset is not a settlement stablecoin (row %)', v_idx;
      END IF;
    END IF;

    INSERT INTO public.transactions (
      user_id, asset_id, platform_id, type, date, amount,
      unit_price, price_currency, total_cost, fee, fee_currency,
      related_asset_id, linked_tx_id, notes
    )
    VALUES (
      v_user_id, v_asset_id, v_platform_id, v_type, v_date, v_amount,
      v_unit_price, v_price_currency, v_total_cost, v_fee, v_fee_currency,
      v_related_asset_id, NULL, v_notes
    )
    RETURNING id INTO v_tx_id;

    -- Track parent lens for the final balance recompute
    v_lens := v_asset_id::text || '::' || v_platform_id::text;
    IF NOT (v_lens = ANY(v_lenses)) THEN
      v_lenses := array_append(v_lenses, v_lens);
    END IF;

    -- Mirrors lib/cash.ts:shouldCreateChild — sells always, buys only
    -- with a funding platform.
    v_needs_child := (v_type = 'sell')
                  OR (v_type = 'buy' AND v_funding_platform_id IS NOT NULL);

    IF v_needs_child AND v_funding_asset_id IS NOT NULL THEN
      -- Stablecoin-funded buy: the leg books at the $1 peg in USD, so only
      -- the asset changes.
      v_cash_asset_id := v_funding_asset_id;
    ELSIF v_needs_child THEN
      -- Resolve fiat asset for price_currency, same rule as
      -- lib/cash.ts:resolveFiatAsset. We trust the seed function to have
      -- created USD/TRY/EUR rows for every user.
      v_cash_asset_id := NULL;
      SELECT id INTO v_cash_asset_id
      FROM public.assets
      WHERE user_id = v_user_id
        AND category = 'fiat'
        AND ticker = v_price_currency
      LIMIT 1;
      IF v_cash_asset_id IS NULL THEN
        RAISE EXCEPTION
          'fiat asset row missing for % (row %); check seed_user_data', v_price_currency, v_idx;
      END IF;
    END IF;

    IF v_needs_child THEN

      -- Same-currency fee participates in the cash amount;
      -- cross-currency fee falls back to total_cost only (matches
      -- lib/cash.ts:computeCashAmount).
      v_same_currency_fee := v_fee_currency IS NULL
                          OR v_fee_currency = v_price_currency;
      v_fee_for_cash := CASE WHEN v_same_currency_fee THEN v_fee ELSE 0 END;

      IF v_type = 'sell' THEN
        v_cash_amount      := v_total_cost - v_fee_for_cash;
        v_cash_type        := 'cash_credit';
        v_cash_platform_id := v_platform_id;
      ELSE
        v_cash_amount      := v_total_cost + v_fee_for_cash;
        v_cash_type        := 'cash_debit';
        v_cash_platform_id := v_funding_platform_id;
      END IF;

      INSERT INTO public.transactions (
        user_id, asset_id, platform_id, type, date, amount,
        unit_price, price_currency, total_cost, fee, fee_currency,
        related_asset_id, linked_tx_id, notes
      )
      VALUES (
        v_user_id, v_cash_asset_id, v_cash_platform_id, v_cash_type, v_date,
        v_cash_amount, 1, v_price_currency, v_cash_amount, 0, NULL,
        NULL, v_tx_id, NULL
      );

      v_lens := v_cash_asset_id::text || '::' || v_cash_platform_id::text;
      IF NOT (v_lens = ANY(v_lenses)) THEN
        v_lenses := array_append(v_lenses, v_lens);
      END IF;
    END IF;

    -- Yield (index, tx_id) so the client can patch its local row state
    row_index := v_idx;
    tx_id     := v_tx_id;
    RETURN NEXT;
  END LOOP;

  -- ── Phase 3: recompute balances for every (asset, platform) touched ──
  -- Same formula as lib/balance.ts:recalculateBalance — kept in lock-step
  -- with the constants in lib/constants/transaction-types.ts (ADD_TYPES /
  -- SUBTRACT_TYPES). If those sets ever change, this function must be
  -- updated in tandem.
  DECLARE
    v_parts text[];
    v_a uuid;
    v_p uuid;
  BEGIN
    FOREACH v_lens IN ARRAY v_lenses LOOP
      v_parts := string_to_array(v_lens, '::');
      v_a := v_parts[1]::uuid;
      v_p := v_parts[2]::uuid;

      INSERT INTO public.holdings (user_id, asset_id, platform_id, balance, updated_at)
      SELECT
        v_user_id,
        v_a,
        v_p,
        COALESCE(SUM(
          CASE
            WHEN type IN ('buy', 'transfer_in', 'dividend', 'interest', 'cash_credit')
              THEN amount
            WHEN type IN ('sell', 'transfer_out', 'fee', 'tax', 'cash_debit')
              THEN -amount
            ELSE 0
          END
        ), 0),
        now()
      FROM public.transactions
      WHERE user_id = v_user_id
        AND asset_id = v_a
        AND platform_id = v_p
      ON CONFLICT (user_id, asset_id, platform_id)
      DO UPDATE SET balance = EXCLUDED.balance, updated_at = now();
    END LOOP;
  END;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.bulk_insert_transactions(jsonb) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.bulk_insert_transactions(jsonb) TO authenticated;
