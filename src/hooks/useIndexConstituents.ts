import { useEffect, useState } from "react"
import { fetchIndexConstituents } from "@/lib/queries/indexConstituents"
import type { IndexConstituent } from "@/types/database"

/**
 * Index constituents for the dashboard's Stock exposure card. `null` until
 * the first load settles, so the card never renders against a list that just
 * hasn't arrived yet. A failed load settles to `[]`: held ETFs then show as
 * their own rows with a "list not loaded yet" note, rather than vanishing.
 * State updates run inside an async IIFE (same pattern as useBenchmark).
 */
export function useIndexConstituents(): IndexConstituent[] | null {
  const [constituents, setConstituents] = useState<IndexConstituent[] | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const rows = await fetchIndexConstituents()
        if (!cancelled) setConstituents(rows)
      } catch (err) {
        console.error(err)
        if (!cancelled) setConstituents([])
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  return constituents
}
