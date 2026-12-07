import { supabase } from "@/lib/supabase"
import { fetchAllPages } from "@/lib/queries/fetchAllPages"
import type { IndexConstituent } from "@/types/database"

/**
 * Every stored index constituent (S&P 500 + Nasdaq-100, ~600 rows) for the
 * Stock exposure look-through (Component 20). Paged by `fetchAllPages`;
 * (index_code, ticker) is the primary key, so it is the paging order.
 */
export async function fetchIndexConstituents(): Promise<IndexConstituent[]> {
  try {
    const rows = await fetchAllPages<IndexConstituent>(
      () => supabase.from("index_constituents").select("*"),
      { unique: ["index_code", "ticker"] },
    )
    // `numeric` arrives as a string from PostgREST.
    return rows.map((r) => ({ ...r, weight: Number(r.weight) }))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Failed to fetch index constituents: ${message}`)
  }
}
