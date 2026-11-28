import { supabase } from "@/lib/supabase"
import { fetchAllPages } from "@/lib/queries/fetchAllPages"
import type { Transaction, ExchangeRate } from "@/types/database"

/**
 * Fetch all transactions for a single asset on a single platform, ordered by date ASC.
 * Used for FIFO calculation on one (asset, platform) pair. Paged: a daily-interest
 * holding passes the 1,000-row API cap on its own.
 */
export async function fetchTransactionsForPnL(
  assetId: string,
  platformId: string,
): Promise<Transaction[]> {
  return fetchAllPages<Transaction>(() =>
    supabase
      .from("transactions")
      .select("*")
      .eq("asset_id", assetId)
      .eq("platform_id", platformId)
      .order("date", { ascending: true })
      .order("created_at", { ascending: true }),
  )
}

/**
 * Fetch all transactions for all assets of a user, ordered by asset_id, platform_id, then date ASC.
 * The grouping by (asset_id, platform_id) happens in the hook. Paged past the
 * 1,000-row API cap (`fetchAllPages`).
 */
export async function fetchTransactionsForAllAssets(
  userId: string,
): Promise<Transaction[]> {
  return fetchAllPages<Transaction>(() =>
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", userId)
      .order("asset_id", { ascending: true })
      .order("platform_id", { ascending: true })
      .order("date", { ascending: true })
      .order("created_at", { ascending: true }),
  )
}

/**
 * Fetch all exchange rates, sorted by date ASC. One row per day, so it grows
 * past the 1,000-row API cap — paged.
 */
export async function fetchAllExchangeRates(): Promise<ExchangeRate[]> {
  // No `id` column: the primary key (date, source) is the paging order.
  return fetchAllPages<ExchangeRate>(
    () => supabase.from("exchange_rates").select("*"),
    { unique: ["date", "source"] },
  )
}
