import type { AssetGroup, EnrichedAsset } from "@/hooks/usePortfolio"
import { filterAssetsBySearch, sortAssets } from "@/lib/portfolio/grouping"

export interface RowGroup {
  key: string
  label: string
  rows: EnrichedAsset[]
}

/** Each class as one flat list, largest first. Cash equivalents arrive nested
 *  under their currency; here they are rows of the same group, so the search
 *  finds them too. Groups the search empties are dropped. */
export function groupRows(groups: AssetGroup[], query: string): RowGroup[] {
  return groups
    .map(({ key, label, assets }) => {
      const flat = assets.flatMap((a) => (a.children ? [a, ...a.children] : [a]))
      return { key, label, rows: sortAssets(filterAssetsBySearch(flat, query), "value") }
    })
    .filter((group) => group.rows.length > 0)
}
