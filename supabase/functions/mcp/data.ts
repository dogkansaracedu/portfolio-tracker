import type { SupabaseClient } from "jsr:@supabase/supabase-js@2"
import { fetchAllPages } from "../_shared/fetch-all-pages.ts"

// Row shapes are the app's (src/types/database.ts); the bundled app code
// checks them, so this loader keeps them loose.
type Row = Record<string, unknown>
type Asset = Row
type Platform = Row & { id: string; name: string }
type HoldingWithDetails = Row & { asset_id: string; platform_id: string; balance: number | string }
type PriceCache = Row & { ticker: string }
type ExchangeRate = Row
type Snapshot = Row
type Transaction = Row

// Loads the same rows the app's contexts load (TransactionDataContext,
// SnapshotsContext, PricesContext, HoldingsContext), through RLS as the caller.

/** Same select as the app's holdings query. */
const HOLDINGS_SELECT =
  "*, assets(name, ticker, price_id, category, tags, is_currency, is_active, at_source_tax_rate), platforms(name, color)"

async function rows<T>(q: PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string) {
  const { data, error } = await q
  if (error) throw new Error(`${what}: ${error.message}`)
  return data ?? []
}

export function loadAssets(db: SupabaseClient): Promise<Asset[]> {
  return fetchAllPages<Asset>(() => db.from("assets").select("*"))
}

export function loadPlatforms(db: SupabaseClient, userId: string): Promise<Platform[]> {
  return rows<Platform>(db.from("platforms").select("*").eq("user_id", userId).order("name"), "platforms")
}

/** The user's owners in the app's order (Component 22); empty without any. */
export function loadOwners(db: SupabaseClient, userId: string): Promise<Row[]> {
  return rows<Row>(
    db.from("owners").select("*").eq("user_id", userId).order("sort_order").order("created_at"),
    "owners",
  )
}

export function loadHoldings(db: SupabaseClient, userId: string): Promise<HoldingWithDetails[]> {
  return rows<HoldingWithDetails>(
    db.from("holdings").select(HOLDINGS_SELECT).eq("user_id", userId).neq("balance", 0),
    "holdings",
  )
}

export async function loadPortfolioData(db: SupabaseClient, userId: string) {
  const [holdings, priceRows, transactions, rates, snapshots, assets] = await Promise.all([
    loadHoldings(db, userId),
    rows<PriceCache>(db.from("price_cache").select("*"), "price_cache"),
    fetchAllPages<Transaction>(() =>
      db
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .order("asset_id", { ascending: true })
        .order("platform_id", { ascending: true })
        .order("date", { ascending: true })
        .order("created_at", { ascending: true })
    ),
    fetchAllPages<ExchangeRate>(() => db.from("exchange_rates").select("*"), { unique: ["date", "source"] }),
    fetchAllPages<Snapshot>(() =>
      db.from("snapshots").select("*").eq("user_id", userId).order("snapshot_date", { ascending: true })
    ),
    loadAssets(db),
  ])
  const prices: Record<string, PriceCache> = {}
  for (const p of priceRows) prices[p.ticker] = p
  return { holdings, prices, transactions, rates, snapshots, assets }
}
