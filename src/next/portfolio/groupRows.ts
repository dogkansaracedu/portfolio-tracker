import type { AssetGroup, EnrichedAsset, GroupBy } from "@/hooks/usePortfolio"
import { ASSET_CLASSES, assetClass } from "@/lib/assetClass"
import { filterAssetsBySearch, sortAssets } from "@/lib/portfolio/grouping"
import { CLASS_STYLE } from "@/next/lib/classStyle"

export interface RowGroup {
  key: string
  label: string
  rows: EnrichedAsset[]
}

const valueOf = (group: RowGroup) =>
  group.rows.reduce((sum, row) => sum + row.currentValueUsd, 0)

/** One flat list per class or per place, the same as on Home, largest first.
 *  By place an asset has a row, with that part of it, in each place. Cash
 *  equivalents arrive nested under their currency; here they are ordinary
 *  rows, so the search finds them too. Groups the search empties are dropped. */
export function groupRows(groups: AssetGroup[], query: string, by: GroupBy): RowGroup[] {
  if (by === "platform") {
    return groups
      .map(({ key, label, assets }) => ({
        key,
        label,
        rows: sortAssets(filterAssetsBySearch(assets, query), "value"),
      }))
      .filter((group) => group.rows.length > 0)
      .sort((a, b) => valueOf(b) - valueOf(a))
  }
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
