import { supabase } from "@/lib/supabase"
import { fetchAllPages } from "@/lib/queries/fetchAllPages"
import type { BenchmarkPrice } from "@/types/database"

/**
 * Fetch the full daily-close series for one benchmark ticker, ordered
 * oldest → newest (callers walk it ascending, e.g. `closesAtOrBefore`).
 *
 * A ticker holds more than the 1,000-row API cap (`max-rows`), so this is
 * paged by `fetchAllPages`; (ticker, date) is the primary key, so `date` is
 * the paging order.
 *
 * Empty array (not null) when the ticker is unknown — keeps consumers
 * branchless.
 */
export async function fetchBenchmarkSeries(
  ticker: string,
): Promise<BenchmarkPrice[]> {
  try {
    return await fetchAllPages<BenchmarkPrice>(
      () => supabase.from("benchmark_prices").select("*").eq("ticker", ticker),
      { unique: ["date"] },
    )
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Failed to fetch benchmark series for ${ticker}: ${message}`,
    )
  }
}
