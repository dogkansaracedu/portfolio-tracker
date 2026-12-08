import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { authorizeRequest, getCallerClient, unauthorizedResponse } from "../_shared/auth.ts"
import { getServiceClient } from "../_shared/client.ts"
import { corsHeaders } from "../_shared/cors.ts"
import { splitPrice } from "../_shared/currency.ts"
import { HOME_TIMEZONE, TROY_OZ_GRAMS } from "../_shared/constants.ts"
import {
  priceWindowStart,
  rebuildFailure,
  rebuildTargetDates,
} from "../_shared/snapshot-rebuild.ts"
import { fetchTefasHistory } from "../_shared/tefas.ts"
import { fetchAllPages } from "../_shared/fetch-all-pages.ts"

// ─── Types ──────────────────────────────────────────────────────────

interface AssetRow {
  id: string
  ticker: string
  price_id: string | null
  name: string
  category: string
  tags: string[] | null
  price_source: string
  is_active: boolean
}

interface PlatformRow {
  id: string
  name: string
  color: string
}

interface TransactionRow {
  id: string
  user_id: string
  asset_id: string
  platform_id: string
  type:
    | "buy"
    | "sell"
    | "transfer_in"
    | "transfer_out"
    | "dividend"
    | "interest"
    | "fee"
    | "tax"
    | "cash_credit"
    | "cash_debit"
  date: string
  amount: number
  unit_price: number
  price_currency: string
  total_cost: number
  fee: number | null
  fee_currency: string | null
}

// ─── Constants ──────────────────────────────────────────────────────

const YAHOO_HEADERS: HeadersInit = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "application/json,text/plain,*/*",
  "Accept-Language": "en-US,en;q=0.9",
}

// ─── Helpers ────────────────────────────────────────────────────────

function isoDate(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate(),
  ).padStart(2, "0")}`
}

function todayIso(): string {
  return isoDate(new Date())
}

/** Every day from `daysBack` ago through `to` (inclusive). */
function dailyRange(to: string, daysBack: number): string[] {
  const out: string[] = []
  const toD = new Date(`${to}T00:00:00Z`)
  for (let i = daysBack; i >= 0; i--) {
    const d = new Date(toD.getTime())
    d.setUTCDate(d.getUTCDate() - i)
    out.push(isoDate(d))
  }
  return out
}

/** Every 7th day from `from` (inclusive) up to but not including `to`,
 *  walking forward. The result starts on `from`'s weekday. */
function weeklyBetween(from: string, to: string): string[] {
  const out: string[] = []
  const fromD = new Date(`${from}T00:00:00Z`)
  const toD = new Date(`${to}T00:00:00Z`)
  const cur = new Date(fromD.getTime())
  while (cur.getTime() < toD.getTime()) {
    out.push(isoDate(cur))
    cur.setUTCDate(cur.getUTCDate() + 7)
  }
  return out
}

/** Find most recent value at or before `date`. Falls back up to 30 days back. */
function lookupAtOrBefore(
  map: Map<string, number>,
  date: string,
): number | null {
  if (map.has(date)) return map.get(date)!
  const d = new Date(`${date}T00:00:00Z`)
  for (let i = 1; i <= 30; i++) {
    d.setUTCDate(d.getUTCDate() - 1)
    const key = isoDate(d)
    if (map.has(key)) return map.get(key)!
  }
  return null
}

// ─── Historical fetch sources ──────────────────────────────────────

async function fetchYahooHistory(
  ticker: string,
  fromTs: number,
  toTs: number,
): Promise<{ closes: Map<string, number>; currency: string }> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    ticker,
  )}?period1=${fromTs}&period2=${toTs}&interval=1d`
  const res = await fetch(url, { headers: YAHOO_HEADERS })
  if (!res.ok) {
    throw new Error(`Yahoo ${ticker} HTTP ${res.status} ${res.statusText}`)
  }
  const data = (await res.json()) as {
    chart?: {
      result?: Array<{
        meta?: { currency?: string }
        timestamp?: number[]
        indicators?: { quote?: Array<{ close?: (number | null)[] }> }
      }>
    }
  }
  const result = data.chart?.result?.[0]
  const closes = new Map<string, number>()
  if (!result) return { closes, currency: "USD" }
  // The currency these closes are quoted in (BIST → TRY, Frankfurt → EUR, …).
  // Same principle as the live fetcher: take it from the source, not the suffix.
  const currency =
    typeof result.meta?.currency === "string" ? result.meta.currency : "USD"
  const timestamps = result.timestamp ?? []
  const closeArr = result.indicators?.quote?.[0]?.close ?? []
  for (let i = 0; i < timestamps.length; i++) {
    const c = closeArr[i]
    if (c == null) continue
    closes.set(isoDate(new Date(timestamps[i] * 1000)), c)
  }
  return { closes, currency }
}

// ─── Balance application ────────────────────────────────────────────

function balanceSign(type: TransactionRow["type"]): number {
  switch (type) {
    case "buy":
    case "transfer_in":
    case "dividend":
    case "interest":
    case "cash_credit":
      return 1
    case "sell":
    case "transfer_out":
    case "fee":
    case "tax":
    case "cash_debit":
      return -1
    default:
      return 0
  }
}

/** Balance per asset → platform after applying every tx dated ≤ `date`.
 *  `txs` must be date-ascending. */
function balancesOn(
  txs: TransactionRow[],
  date: string,
): Map<string, Map<string, number>> {
  const balances = new Map<string, Map<string, number>>()
  for (const t of txs) {
    if (t.date.slice(0, 10) > date) break
    const sign = balanceSign(t.type)
    if (sign === 0) continue
    const inner = balances.get(t.asset_id) ?? new Map<string, number>()
    const cur = inner.get(t.platform_id) ?? 0
    inner.set(t.platform_id, cur + sign * Number(t.amount))
    balances.set(t.asset_id, inner)
  }
  return balances
}

function homeTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: HOME_TIMEZONE }).format(new Date())
}

function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message
  if (e && typeof e === "object" && "message" in e) return String(e.message)
  return String(e)
}

// ─── Main handler ──────────────────────────────────────────────────

Deno.serve(async (req) => {
  const origin = req.headers.get("origin")
  const jsonHeaders = { ...corsHeaders(origin), "Content-Type": "application/json" }

  function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: jsonHeaders })
  }

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) })
  }

  try {
    // Two callers: the snapshot-rebuild cron (X-Cron-Token), which drains the
    // rebuild queue, and a signed-in user pressing the Settings button, who
    // only ever reads and rewrites their own rows through RLS.
    const caller = await authorizeRequest(req, { allowCron: true })
    if (caller.kind === "cron") return json(await drainQueue())
    if (caller.kind !== "user") return unauthorizedResponse(corsHeaders(origin))

    let body: { granularity?: "monthly" | "tx_dates"; overwrite?: boolean } = {}
    try {
      body = await req.json()
    } catch {
      // empty body OK
    }
    let supabase: SupabaseClient
    let result: RebuildResult
    try {
      supabase = getCallerClient(req, caller.jwt)
      result = await rebuild(supabase, caller.userId, {
        kind: "manual",
        granularity: body.granularity ?? "monthly",
        overwrite: body.overwrite ?? false,
      })
    } catch (e) {
      return json({ error: errorMessage(e) }, 500)
    }
    return json(result.response)
  } catch (e) {
    // Catch-all so an uncaught throw returns an actionable JSON body instead
    // of an opaque "non-2xx status code".
    const message = e instanceof Error
      ? `${e.message}\n${e.stack ?? ""}`.trim()
      : String(e)
    return json({ error: `backfill-snapshots crashed: ${message}` }, 500)
  }
})

// ─── Automatic rebuild (cron) ──────────────────────────────────────

/**
 * Claim the due queue rows (quiet for 2 minutes, not in flight) and rebuild
 * each user's snapshots from the queued day. Runs as the service role, so
 * every read and write below filters on the queued user explicitly. The row
 * is cleared only on success; see `rebuildFailure` for what counts as one.
 */
async function drainQueue(): Promise<unknown> {
  const supabase = getServiceClient()
  const { data: claimed, error: claimErr } = await supabase.rpc("claim_snapshot_rebuilds")
  if (claimErr) throw new Error(`claim_snapshot_rebuilds: ${claimErr.message}`)

  const runs: unknown[] = []
  for (const row of (claimed ?? []) as Array<{
    user_id: string
    from_date: string
    requested_at: string
  }>) {
    let failure: string | null
    let summary: Record<string, unknown> = {}
    try {
      const r = await rebuild(supabase, row.user_id, {
        kind: "queue",
        fromDate: row.from_date,
      })
      failure = rebuildFailure({
        writeError: r.writeError,
        skippedDates: r.skippedDates,
        sourceErrors: r.sourceErrors,
      })
      summary = {
        target_count: r.response.target_count,
        snapshots_written: r.response.snapshots_written,
        skipped_dates: r.skippedDates,
        source_errors: r.sourceErrors,
      }
    } catch (e) {
      failure = errorMessage(e)
    }
    const { error: finishErr } = await supabase.rpc("finish_snapshot_rebuild", {
      p_user_id: row.user_id,
      p_requested_at: row.requested_at,
      p_error: failure,
    })
    const run = {
      user_id: row.user_id,
      from_date: row.from_date,
      ok: failure === null,
      error: failure ?? undefined,
      finish_error: finishErr?.message,
      ...summary,
    }
    console.log(`[rebuild] ${JSON.stringify(run)}`)
    runs.push(run)
  }
  return { runs, timestamp: new Date().toISOString() }
}

// ─── Rebuild ────────────────────────────────────────────────────────

type RebuildPlan =
  | { kind: "manual"; granularity: "monthly" | "tx_dates"; overwrite: boolean }
  /** Rewrite the existing snapshots from `fromDate` through yesterday. */
  | { kind: "queue"; fromDate: string }

interface RebuildResult {
  /** The body the Settings card reads (`BackfillResult` on the client). */
  response: Record<string, unknown> & { target_count: number; snapshots_written: number }
  skippedDates: string[]
  /** Price/rate source failures, before skip warnings were appended. */
  sourceErrors: string[]
  writeError: string | null
}

async function rebuild(
  supabase: SupabaseClient,
  userId: string,
  plan: RebuildPlan,
): Promise<RebuildResult> {
  // The client is either the caller's (RLS) or the service role (queue).
  // Every user-owned read and write below filters on userId explicitly, which
  // is what keeps the service-role path to the queued user.
  const errors: string[] = []

  // ── Load assets, platforms, transactions ───────────────────────
  const { data: assetsRaw, error: assetsErr } = await supabase
    .from("assets")
    .select("id, ticker, price_id, name, category, tags, price_source, is_active")
  if (assetsErr) throw new Error(`load assets: ${assetsErr.message}`)
  const assets = (assetsRaw ?? []) as AssetRow[]
  const assetsById = new Map<string, AssetRow>()
  // Keyed by the price-fetch key (price_id ?? ticker), matching how
  // priceMaps and the held set below are keyed.
  const assetsByPriceId = new Map<string, AssetRow>()
  for (const a of assets) {
    assetsById.set(a.id, a)
    assetsByPriceId.set(a.price_id ?? a.ticker, a)
  }

  const { data: platformsRaw, error: platformsErr } = await supabase
    .from("platforms")
    .select("id, name, color")
    .eq("user_id", userId)
  if (platformsErr) throw new Error(`load platforms: ${platformsErr.message}`)
  const platformsById = new Map<string, PlatformRow>()
  for (const p of (platformsRaw ?? []) as PlatformRow[]) {
    platformsById.set(p.id, p)
  }

  // Paged past the 1,000-row API cap: a truncated replay writes wrong totals.
  let txs: TransactionRow[]
  try {
    txs = await fetchAllPages<TransactionRow>(() =>
      supabase
        .from("transactions")
        .select(
          "id, user_id, asset_id, platform_id, type, date, amount, unit_price, price_currency, total_cost, fee, fee_currency",
        )
        .eq("user_id", userId)
        .order("date", { ascending: true }),
    )
  } catch (e) {
    throw new Error(`load transactions: ${errorMessage(e)}`)
  }

  const nothingToDo = (note: string): RebuildResult => ({
    // A valid BackfillResult shape so the client doesn't trip on missing
    // fields when there is genuinely nothing to do.
    response: {
      target_dates: [],
      target_count: 0,
      snapshots_written: 0,
      tickers_priced: [],
      sample: [],
      errors: [note],
      timestamp: new Date().toISOString(),
    },
    skippedDates: [],
    sourceErrors: [],
    writeError: null,
  })
  if (txs.length === 0) return nothingToDo("No transactions to backfill")

  // ── Determine target dates ─────────────────────────────────────
  const earliestTxDate = txs[0].date.slice(0, 10)
  let targetDates: string[]
  let today: string
  let windowStart: string

  if (plan.kind === "queue") {
    // Today's row is not ours (live trailing write, 23:55 job): stop at
    // yesterday in the home timezone. Only existing rows are rewritten.
    today = homeTodayIso()
    let existing: Array<{ snapshot_date: string }>
    try {
      existing = await fetchAllPages<{ snapshot_date: string }>(() =>
        supabase
          .from("snapshots")
          .select("snapshot_date")
          .eq("user_id", userId)
          .gte("snapshot_date", plan.fromDate)
          .lt("snapshot_date", today)
          .order("snapshot_date", { ascending: true }),
      )
    } catch (e) {
      throw new Error(`load snapshots: ${errorMessage(e)}`)
    }
    targetDates = rebuildTargetDates(
      existing.map((s) => s.snapshot_date),
      plan.fromDate,
      today,
    )
    if (targetDates.length === 0) return nothingToDo("No snapshots in range")
    windowStart = priceWindowStart(earliestTxDate, targetDates[0])
  } else {
    today = todayIso()
    windowStart = earliestTxDate
    // Build target date set:
    //   monthly  → every month-start since earliest tx + every day in the
    //              last 30 days (so 1G/1H ranges in the dashboard hero have
    //              data points to draw, not just 1 May + today).
    //   tx_dates → only the days a transaction happened.
    // "today" is always included.
    const targetSet = new Set<string>()
    if (plan.granularity === "monthly") {
      // Two-tier density:
      //   Last 30 days  → daily (smooth recent ranges)
      //   Older         → weekly walking back from 31 days ago to first tx
      // Anchor first tx so charts start at the actual entry point.
      targetSet.add(earliestTxDate)

      const daily = dailyRange(today, 30)
      for (const d of daily) {
        if (d >= earliestTxDate) targetSet.add(d)
      }

      // Weekly tier: 31+ days back, walking from earliestTxDate forward in
      // 7-day steps, stopping before the daily tier begins.
      const dailyStart = daily[0] // 30 days ago
      for (const d of weeklyBetween(earliestTxDate, dailyStart)) {
        targetSet.add(d)
      }
    } else {
      for (const t of txs) targetSet.add(t.date.slice(0, 10))
    }
    targetSet.add(today)
    targetDates = [...targetSet].sort()
  }

  // ── Fetch historical prices ────────────────────────────────────
  const fromTs =
    Math.floor(new Date(`${windowStart}T00:00:00Z`).getTime() / 1000) -
    7 * 86400
  const toTs =
    Math.floor(new Date(`${today}T00:00:00Z`).getTime() / 1000) + 86400

  // Replay once per target date; the same balances drive pricing below.
  const balancesByDate = new Map<string, Map<string, Map<string, number>>>()
  for (const date of targetDates) balancesByDate.set(date, balancesOn(txs, date))

  // Price only what is held on a target date, keyed by the fetch key
  // (price_id ?? ticker) so priceMaps lines up. Also record each key's
  // earliest tx date (txs are date-ascending) so per-asset fetchers (TEFAS)
  // can request only the window the asset was actually held.
  const heldPriceIds = new Set<string>()
  for (const balances of balancesByDate.values()) {
    for (const [assetId, perPlatform] of balances) {
      const a = assetsById.get(assetId)
      if (!a) continue
      if ([...perPlatform.values()].some((b) => b > 1e-9)) {
        heldPriceIds.add(a.price_id ?? a.ticker)
      }
    }
  }
  const earliestTxByPriceId = new Map<string, string>()
  for (const t of txs) {
    const a = assetsById.get(t.asset_id)
    if (!a) continue
    const pid = a.price_id ?? a.ticker
    if (!earliestTxByPriceId.has(pid)) {
      earliestTxByPriceId.set(pid, t.date.slice(0, 10))
    }
  }

  // priceMaps is keyed by price_id (price_id ?? ticker) everywhere.
  const priceMaps = new Map<string, Map<string, number>>()
  // Source currency per symbol (Yahoo `meta.currency`; TEFAS is always TRY),
  // used to convert its native closes to USD. Symbols not listed here are
  // treated as USD (XAU_GRAM is derived from USD/oz).
  const currencyByPriceId = new Map<string, string>()

  // Stocks, crypto, and tokenized gold via Yahoo (sequential w/ small delay)
  const yahooPriceIds = [...heldPriceIds].filter((pid) => {
    const a = assetsByPriceId.get(pid)
    return a?.price_source === "yahoo"
  })
  for (const priceId of yahooPriceIds) {
    try {
      const { closes, currency } = await fetchYahooHistory(priceId, fromTs, toTs)
      priceMaps.set(priceId, closes)
      currencyByPriceId.set(priceId, currency)
      await new Promise((r) => setTimeout(r, 800))
    } catch (e) {
      errors.push(
        `Yahoo ${priceId}: ${e instanceof Error ? e.message : String(e)}`,
      )
    }
  }

  // Turkish funds via TEFAS — daily NAVs, always TRY, same endpoint the live
  // fetcher uses. The API serves at most 60 months back from today; a fund
  // held longer than that stays unpriced on the oldest dates (which are then
  // skipped + reported below, never silently dropped).
  const tefasPriceIds = [...heldPriceIds].filter((pid) => {
    const a = assetsByPriceId.get(pid)
    return a?.price_source === "tefas"
  })
  for (const priceId of tefasPriceIds) {
    const heldFrom = earliestTxByPriceId.get(priceId) ?? earliestTxDate
    const from = heldFrom > windowStart ? heldFrom : windowStart
    const { status, closes } = await fetchTefasHistory(priceId, from)
    if (closes.size === 0) {
      errors.push(
        `TEFAS ${priceId}: ${status === null ? "request failed" : `HTTP ${status}, no NAVs`}`,
      )
    } else {
      priceMaps.set(priceId, closes)
      currencyByPriceId.set(priceId, "TRY")
    }
    // Be gentle on TEFAS: 1s between fetches, same as the live fetcher.
    await new Promise((r) => setTimeout(r, 1000))
  }

  // Physical gold (XAU_GRAM) via Yahoo gold futures (GC=F is USD/oz)
  if (heldPriceIds.has("XAU_GRAM")) {
    try {
      const { closes: oz } = await fetchYahooHistory("GC=F", fromTs, toTs)
      const gram = new Map<string, number>()
      for (const [d, v] of oz) gram.set(d, v / TROY_OZ_GRAMS)
      priceMaps.set("XAU_GRAM", gram)
      await new Promise((r) => setTimeout(r, 800))
    } catch (e) {
      errors.push(
        `Yahoo XAU_GRAM (GC=F): ${e instanceof Error ? e.message : String(e)}`,
      )
    }
  }

  // USD/TRY via Yahoo (TRY=X)
  let usdTryMap = new Map<string, number>()
  try {
    usdTryMap = (await fetchYahooHistory("TRY=X", fromTs, toTs)).closes
    await new Promise((r) => setTimeout(r, 800))
  } catch (e) {
    errors.push(`Yahoo TRY=X: ${e instanceof Error ? e.message : String(e)}`)
  }

  // EUR/TRY via Yahoo (EURTRY=X)
  let eurTryMap = new Map<string, number>()
  try {
    eurTryMap = (await fetchYahooHistory("EURTRY=X", fromTs, toTs)).closes
  } catch (e) {
    errors.push(`Yahoo EURTRY=X: ${e instanceof Error ? e.message : String(e)}`)
  }

  // Manual gap-filler closes (`manual_prices` table) — e.g. fresh BIST IPOs
  // whose first days predate Yahoo's history window. A manual row only fills
  // a (price_id, date) hole the primary source left; fetched closes win.
  {
    const { data: manualRows, error: manualErr } = await supabase
      .from("manual_prices")
      .select("price_id, price_date, close, currency")
      .in("price_id", [...heldPriceIds])
    if (manualErr) errors.push(`manual_prices: ${manualErr.message}`)
    for (const row of manualRows ?? []) {
      let map = priceMaps.get(row.price_id)
      if (!map) {
        map = new Map()
        priceMaps.set(row.price_id, map)
      }
      if (!map.has(row.price_date)) map.set(row.price_date, Number(row.close))
      if (!currencyByPriceId.has(row.price_id)) {
        currencyByPriceId.set(row.price_id, row.currency)
      }
    }
  }
  const sourceErrors = [...errors]

  // ── Compute snapshots for every target date ─────────────────────
  const inserts: Array<{
    user_id: string
    snapshot_date: string
    total_usd: number
    total_try: number
    breakdown: unknown
  }> = []
  // Dates this run could NOT price (date → unpriced tickers). These are
  // excluded from the overwrite wipe and reported in the result — a skip
  // must never silently delete or hide a date.
  const skippedDates = new Map<string, string[]>()

  for (const date of targetDates) {
    const balances = balancesByDate.get(date)!

    // Rates at date. A missing USD/TRY makes every TRY figure (and every
    // TRY-quoted price) a guess, so a holding date without it is skipped
    // below rather than written with the placeholder.
    const usdTryAt = lookupAtOrBefore(usdTryMap, date)
    const usdTry = usdTryAt ?? 30
    const eurTry = lookupAtOrBefore(eurTryMap, date) ?? 33
    const goldGramUsd = lookupAtOrBefore(
      priceMaps.get("XAU_GRAM") ?? new Map(),
      date,
    )
    const goldGramTry = goldGramUsd != null ? goldGramUsd * usdTry : null

    let totalUsd = 0
    let totalTry = 0
    const byCategory: Record<
      string,
      { usd: number; try: number; pct: number }
    > = {}
    const byPlatform: Record<
      string,
      { usd: number; try: number; color: string; pct: number }
    > = {}
    const byTag: Record<string, { usd: number; try: number; pct: number }> = {}
    const byAsset: Array<{
      ticker: string
      name: string
      platform: string
      amount: number
      price_usd: number
      value_usd: number
      value_try: number
    }> = []

    for (const [assetId, perPlatform] of balances) {
      const a = assetsById.get(assetId)
      if (!a || !a.is_active) continue

      // Resolve price USD at this date. Key the special cases and the
      // priceMaps lookup on the fetch key (price_id ?? ticker).
      const priceId = a.price_id ?? a.ticker
      let priceUsd = 0
      if (priceId === "USD") priceUsd = 1
      else if (priceId === "TRY") priceUsd = 1 / usdTry
      else if (priceId === "EUR") priceUsd = eurTry / usdTry
      else {
        const map = priceMaps.get(priceId)
        if (map) {
          const close = lookupAtOrBefore(map, date) ?? 0
          // Convert the source-currency close (BIST→TRY, etc.) to USD using
          // the date's rates. Was previously booked as USD verbatim, which
          // inflated TRY-quoted stocks ~30-45x.
          const currency = currencyByPriceId.get(priceId) ?? "USD"
          const eurUsd = usdTry ? eurTry / usdTry : null
          priceUsd =
            splitPrice(close, currency, { usdTry, eurUsd })?.price_usd ?? 0
        }
      }
      const priceTry = priceUsd * usdTry

      for (const [platformId, balance] of perPlatform) {
        if (balance <= 1e-9) continue
        const p = platformsById.get(platformId)
        if (!p) continue

        const valueUsd = balance * priceUsd
        const valueTry = balance * priceTry
        totalUsd += valueUsd
        totalTry += valueTry

        byAsset.push({
          ticker: a.ticker,
          name: a.name,
          platform: p.name,
          amount: balance,
          price_usd: priceUsd,
          value_usd: valueUsd,
          value_try: valueTry,
        })

        if (!byCategory[a.category])
          byCategory[a.category] = { usd: 0, try: 0, pct: 0 }
        byCategory[a.category].usd += valueUsd
        byCategory[a.category].try += valueTry

        if (!byPlatform[p.name]) {
          byPlatform[p.name] = { usd: 0, try: 0, color: p.color, pct: 0 }
        }
        byPlatform[p.name].usd += valueUsd
        byPlatform[p.name].try += valueTry

        for (const tag of a.tags ?? []) {
          if (!byTag[tag]) byTag[tag] = { usd: 0, try: 0, pct: 0 }
          byTag[tag].usd += valueUsd
          byTag[tag].try += valueTry
        }
      }
    }

    const safePct = (n: number) =>
      totalUsd > 0 ? (n / totalUsd) * 100 : 0
    for (const k of Object.keys(byCategory))
      byCategory[k].pct = safePct(byCategory[k].usd)
    for (const k of Object.keys(byPlatform))
      byPlatform[k].pct = safePct(byPlatform[k].usd)
    for (const k of Object.keys(byTag))
      byTag[k].pct = safePct(byTag[k].usd)

    // Skip only when at least one held asset couldn't be priced
    // (partial data — typically a holding bought before its price-history
    // window). An empty portfolio is a real, honest state: the user
    // closed all positions. Write a 0-valued snapshot so charts render
    // a flat $0 line through that period instead of an interpolated
    // gap. Percent-change consumers handle 0-anchor by falling back to
    // invested-capital as denominator.
    const unpricedTickers = [
      ...new Set(
        byAsset
          .filter((a) => a.amount > 0 && a.price_usd <= 0)
          .map((a) => a.ticker),
      ),
    ]
    if (usdTryAt == null && byAsset.length > 0) unpricedTickers.push("USD/TRY")
    if (unpricedTickers.length > 0) {
      console.log(
        `[backfill] skip ${userId} ${date}: unpriced ${unpricedTickers.join(", ")}`,
      )
      skippedDates.set(date, unpricedTickers)
      continue
    }

    inserts.push({
      user_id: userId,
      snapshot_date: date,
      total_usd: totalUsd,
      total_try: totalTry,
      breakdown: {
        rates: {
          usd_try: usdTry,
          eur_try: eurTry,
          gold_gram_try: goldGramTry,
        },
        by_category: byCategory,
        by_platform: byPlatform,
        by_tag: byTag,
        by_asset: byAsset,
      },
    })
  }

  // ── Surface skipped dates in the result ──────────────────────────
  // One warning line (the Settings card renders `errors`), plus the
  // structured `skipped` field in the response.
  const skippedList = [...skippedDates.keys()].sort()
  let skipped: Array<{ user_id: string; dates: string[]; unpriced: string[] }> | undefined
  if (skippedList.length > 0) {
    const tickers = [...new Set([...skippedDates.values()].flat())].sort()
    skipped = [{ user_id: userId, dates: skippedList, unpriced: tickers }]
    errors.push(
      `skipped ${skippedList.length} date(s) with unpriced holdings (${tickers.join(", ")}): ${skippedList[0]} → ${skippedList[skippedList.length - 1]}`,
    )
  }

  // ── Optionally wipe existing snapshots in the affected range ─────
  // Manual overwrite only; the automatic rebuild never deletes.
  // Range-based wipe (not date-list wipe). Earlier behavior deleted
  // only the exact dates this run is about to write — but stale rows
  // from prior runs with different cadences (e.g. an old weekly
  // snapshot the new run doesn't target this time) survived. The user
  // expectation for "overwrite existing snapshots" is "wipe the slate
  // for the affected user-history window, then rewrite", so we delete
  // every snapshot in [earliestTxDate, today] for the user —
  // EXCEPT dates this run failed to price. Deleting a date we can't
  // rewrite is permanent data loss, not an overwrite (that's exactly
  // how 2026-06-01 → 06-10 were lost on 2026-06-10, when a TEFAS
  // holding was unpriceable here): an existing row on a skipped date
  // survives instead.
  if (plan.kind === "manual" && plan.overwrite && inserts.length > 0) {
    let del = supabase
      .from("snapshots")
      .delete()
      .eq("user_id", userId)
      .gte("snapshot_date", earliestTxDate)
      .lte("snapshot_date", today)
    if (skippedList.length > 0) {
      del = del.not("snapshot_date", "in", `(${skippedList.join(",")})`)
    }
    const { error: delErr } = await del
    if (delErr) errors.push(`delete existing: ${delErr.message}`)
  }

  // ── Upsert all snapshots ───────────────────────────────────────
  let written = 0
  let writeError: string | null = null
  if (inserts.length > 0) {
    const { data: upserted, error: upErr } = await supabase
      .from("snapshots")
      .upsert(inserts, { onConflict: "user_id,snapshot_date" })
      .select("id")
    if (upErr) {
      writeError = `upsert: ${upErr.message}`
      errors.push(writeError)
    } else written = upserted?.length ?? 0
  }

  return {
    response: {
      target_dates: targetDates,
      target_count: targetDates.length,
      snapshots_written: written,
      tickers_priced: [...priceMaps.keys()],
      sample: inserts.slice(0, 3).map((i) => ({
        date: i.snapshot_date,
        total_usd: i.total_usd,
        total_try: i.total_try,
      })),
      skipped,
      errors: errors.length > 0 ? errors : undefined,
      timestamp: new Date().toISOString(),
    },
    skippedDates: skippedList,
    sourceErrors,
    writeError,
  }
}
