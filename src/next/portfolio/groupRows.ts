import type { AssetGroup, EnrichedAsset } from "@/hooks/usePortfolio"
import { ASSET_CLASSES, assetClass, type AssetClass } from "@/lib/assetClass"
import { filterAssetsBySearch, sortAssets } from "@/lib/portfolio/grouping"
import { CLASS_STYLE } from "@/next/lib/classStyle"

export interface RowGroup {
  key: AssetClass
  label: string
  rows: EnrichedAsset[]
}

const valueOf = (group: RowGroup) =>
  group.rows.reduce((sum, row) => sum + row.currentValueUsd, 0)

/** One flat list per class, the same classes as Home, largest first. Cash
 *  equivalents arrive nested under their currency; here they are ordinary
 *  rows, so the search finds them too. Classes the search empties are dropped. */
export function groupRows(groups: AssetGroup[], query: string): RowGroup[] {
  const flat = groups.flatMap(({ assets }) =>
    assets.flatMap((a) => (a.children ? [a, ...a.children] : [a])),
  )
  const rows = sortAssets(filterAssetsBySearch(flat, query), "value")
  return ASSET_CLASSES
    .map((key) => ({
      key,
      label: CLASS_STYLE[key].name,
      rows: rows.filter((row) => assetClass(row) === key),
    }))
    .filter((group) => group.rows.length > 0)
    .sort((a, b) => valueOf(b) - valueOf(a))
}
