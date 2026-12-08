import { getServiceClient } from "../_shared/client.ts"
import { corsHeaders } from "../_shared/cors.ts"
import { HOME_TIMEZONE, STALE_PRICE_MS } from "../_shared/constants.ts"
import { fetchAllPages, type PageableQuery } from "../_shared/fetch-all-pages.ts"
import {
  nativeCurrency,
  planDailyInterest,
  type AccrualPosition,
  type LedgerTransaction,
} from "../_shared/interest-accrual.ts"

/**
 * Interest auto-booking (Component 16): calculated daily, one row per month.
 * Called by the pg_cron job `daily-interest-booking` at 00:10
 * Europe/Istanbul with the X-Cron-Token. Cron-only: a signed-in user's token
 * is refused, so nobody can trigger a booking for any account from the
 * browser.
 *
 * For every open position with auto_book on: load its asset+platform
 * transactions, plan the completed months and the current month so far with
 * the pure planner, and hand the rows to `book_daily_interest` (one atomic
 * call per position: write the month rows over the position's running row,
 * recompute the holding, advance last_booked_on past completed months). A
 * missed run is caught up the next day. One position failing never stops the
 * others; the response lists a result per position.
 */
interface PositionRow extends AccrualPosition {
  id: string
  user_id: string
  asset_id: string
  platform_id: string
  assets: {
    ticker: string
    price_id: string | null
    category: string
    is_currency: boolean
  } | null
}

interface PriceRow {
  ticker: string
  price_usd: number | null
  price_try: number | null
  updated_at: string | null
}

type PositionResult = {
  position_id: string
  asset: string | null
  status: "booked" | "up_to_date" | "skipped" | "error"
  rows_booked?: number
  last_booked_on?: string | null
  /** Per booked month: the period covered, the sums, and the row's date. */
  months?: Array<{
    month: string
    running: boolean
    from: string
    to: string
    gross: string
    withholding: string
    net: string
    booked_on: string | null
  }>
  reason?: string
}

function json(body: unknown, origin: string | null, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  })
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin")
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) })
  }

  const expectedToken = Deno.env.get("CRON_TOKEN")
  const providedToken = req.headers.get("X-Cron-Token")
  if (!expectedToken || providedToken !== expectedToken) {
    return json({ error: "unauthorized" }, origin, 401)
  }

  const supabase = getServiceClient()
  // Same home-day stamp as take-snapshots (mirror of homeDayIso()).
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: HOME_TIMEZONE }).format(new Date())
  const nowMs = Date.now()

  const { data: positionRows, error: posErr } = await supabase
    .from("interest_positions")
    .select(
      "id, user_id, asset_id, platform_id, auto_book, is_closed, apr, withholding_rate, started_at, expires_at, last_booked_on, assets(ticker, price_id, category, is_currency)",
    )
    .eq("auto_book", true)
    .eq("is_closed", false)
  if (posErr) return json({ error: `interest_positions: ${posErr.message}` }, origin, 500)

  const { data: priceRows, error: priceErr } = await supabase
    .from("price_cache")
    .select("ticker, price_usd, price_try, updated_at")
  if (priceErr) return json({ error: `price_cache: ${priceErr.message}` }, origin, 500)
  const prices = new Map<string, PriceRow>()
  for (const p of (priceRows ?? []) as PriceRow[]) prices.set(p.ticker, p)

  /** Cached price in the asset's native currency, or null when missing/stale. */
  function nativePriceFor(asset: NonNullable<PositionRow["assets"]>): number | null {
    const row = prices.get(asset.price_id ?? asset.ticker)
    if (!row) return null
    if (row.updated_at && nowMs - new Date(row.updated_at).getTime() > STALE_PRICE_MS) return null
    const currency = nativeCurrency(asset)
    const price = currency === "USD" ? row.price_usd : currency === "TRY" ? row.price_try : null
    return price != null && price > 0 ? price : null
  }

  /** The whole asset+platform ledger. Paged: the API caps a response at
   *  1000 rows and a TRY cash holding gains a row a day, so a truncated read
   *  would book on a wrong balance. */
  async function loadLedger(p: PositionRow): Promise<LedgerTransaction[]> {
    try {
      return await fetchAllPages<LedgerTransaction>(
        () =>
          supabase
            .from("transactions")
            .select("type, amount, date, notes, interest_position_id")
            .eq("user_id", p.user_id)
            .eq("asset_id", p.asset_id)
            .eq("platform_id", p.platform_id)
            .order("date", { ascending: true }) as unknown as PageableQuery<LedgerTransaction>,
      )
    } catch (err) {
      const message = err instanceof Error ? err.message : (err as { message?: string })?.message
      throw new Error(`transactions: ${message ?? String(err)}`)
    }
  }

  async function bookOne(p: PositionRow): Promise<PositionResult> {
    const base = { position_id: p.id, asset: p.assets?.ticker ?? null }
    if (!p.assets) return { ...base, status: "error", reason: "asset not found" }

    const plan = planDailyInterest({
      positionId: p.id,
      position: p,
      asset: p.assets,
      transactions: await loadLedger(p),
      today,
      nativePrice: p.assets.is_currency ? null : nativePriceFor(p.assets),
    })

    switch (plan.kind) {
      case "ineligible":
        return { ...base, status: "skipped", reason: plan.reason }
      case "up_to_date":
        return { ...base, status: "up_to_date", last_booked_on: p.last_booked_on }
      case "no_price":
        return {
          ...base,
          status: "skipped",
          reason: `no usable price for ${p.assets.ticker}; ${plan.pendingFrom}..${plan.pendingTo} left for the next run`,
          last_booked_on: p.last_booked_on,
        }
      case "planned": {
        const { data, error } = await supabase.rpc("book_daily_interest", {
          p_position_id: p.id,
          p_expected_last_booked_on: p.last_booked_on,
          p_new_last_booked_on: plan.lastBookedOn,
          p_rows: plan.rows,
        })
        if (error) throw new Error(`book_daily_interest: ${error.message}`)
        return {
          ...base,
          status: "booked",
          rows_booked: typeof data === "number" ? data : plan.rows.length,
          last_booked_on: plan.lastBookedOn,
          months: plan.months.map((m) => ({
            month: m.month,
            running: m.running,
            from: m.from,
            to: m.to,
            gross: m.gross,
            withholding: m.withholding,
            net: m.net,
            booked_on: m.bookedOn,
          })),
        }
      }
    }
  }

  const results: PositionResult[] = []
  for (const p of (positionRows ?? []) as unknown as PositionRow[]) {
    try {
      results.push(await bookOne(p))
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err)
      console.error(`book-daily-interest: position ${p.id}: ${reason}`)
      results.push({ position_id: p.id, asset: p.assets?.ticker ?? null, status: "error", reason })
    }
  }

  return json(
    {
      date: today,
      positions: results.length,
      rows_booked: results.reduce((n, r) => n + (r.rows_booked ?? 0), 0),
      results,
      timestamp: new Date().toISOString(),
    },
    origin,
  )
})
