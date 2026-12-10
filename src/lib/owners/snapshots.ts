import BigNumber from "bignumber.js"
import { BN_HUNDRED, BN_ZERO, bn } from "@/lib/config"
import type {
  Asset,
  IntradaySnapshot,
  Snapshot,
  SnapshotBreakdown,
} from "@/types/database"

/** Catalog fields the regrouping reads, keyed by ticker. */
export type AssetGrouping = Pick<Asset, "category" | "tags">

/** Fallback when a platform has no stored entry to copy the colour from
 *  (the platforms table's column default). */
const DEFAULT_PLATFORM_COLOR = "#6366f1"

type Acc = { usd: BigNumber; try: BigNumber }

function add(map: Map<string, Acc>, key: string, usd: number, tryVal: number) {
  const cur = map.get(key) ?? { usd: BN_ZERO, try: BN_ZERO }
  map.set(key, { usd: cur.usd.plus(bn(usd)), try: cur.try.plus(bn(tryVal)) })
}

/** Same pct rule as the snapshot builders: share of total USD × 100, 0 when
 *  the total is not positive. */
function pctOf(usd: BigNumber, total: BigNumber): number {
  return total.isGreaterThan(0) ? usd.div(total).times(BN_HUNDRED).toNumber() : 0
}

/**
 * One owner's view of a stored daily snapshot (Component 22). Derived at read
 * time from `breakdown.by_asset` (whose values sum to the stored total), so
 * per-owner history exists retroactively:
 * - `by_asset`: entries on the owner's platforms, passed through untouched
 * - totals: re-summed from those entries
 * - `by_platform`: re-summed per platform name, colour copied from the stored entry
 * - `by_category` / `by_tag`: regrouped through the asset catalog by ticker,
 *   the builders' rules (category exclusive, tags may overlap); a ticker no
 *   longer in the catalog still counts in totals and `by_platform` but in no
 *   category or tag. Categories/tags are today's, not the day's.
 * - `pct`: recomputed against the owner's total
 * Returns null when the row has no `by_asset` to derive from.
 */
export function deriveOwnerSnapshot(
  snapshot: Snapshot,
  ownerPlatformNames: ReadonlySet<string>,
  assetsByTicker: ReadonlyMap<string, AssetGrouping>,
): Snapshot | null {
  const breakdown = snapshot.breakdown
  if (!breakdown?.by_asset) return null

  const byAsset = breakdown.by_asset.filter((a) => ownerPlatformNames.has(a.platform))
  const platforms = new Map<string, Acc>()
  const categories = new Map<string, Acc>()
  const tags = new Map<string, Acc>()
  let totalUsd = BN_ZERO
  let totalTry = BN_ZERO

  for (const a of byAsset) {
    totalUsd = totalUsd.plus(bn(a.value_usd))
    totalTry = totalTry.plus(bn(a.value_try))
    add(platforms, a.platform, a.value_usd, a.value_try)
    const asset = assetsByTicker.get(a.ticker)
    if (!asset) continue
    add(categories, asset.category, a.value_usd, a.value_try)
    for (const tag of asset.tags ?? []) add(tags, tag, a.value_usd, a.value_try)
  }

  const group = (map: Map<string, Acc>) => {
    const out: Record<string, { usd: number; try: number; pct: number }> = {}
    for (const [k, v] of map) {
      out[k] = { usd: v.usd.toNumber(), try: v.try.toNumber(), pct: pctOf(v.usd, totalUsd) }
    }
    return out
  }

  const byPlatform: SnapshotBreakdown["by_platform"] = {}
  for (const [name, v] of platforms) {
    byPlatform[name] = {
      usd: v.usd.toNumber(),
      try: v.try.toNumber(),
      color: breakdown.by_platform?.[name]?.color ?? DEFAULT_PLATFORM_COLOR,
      pct: pctOf(v.usd, totalUsd),
    }
  }

  return {
    ...snapshot,
    total_usd: totalUsd.toNumber(),
    total_try: totalTry.toNumber(),
    breakdown: {
      rates: breakdown.rates,
      by_category: group(categories),
      by_platform: byPlatform,
      by_tag: group(tags),
      by_asset: byAsset,
    },
  }
}

/** `deriveOwnerSnapshot` over a series; rows it cannot derive are dropped. */
export function deriveOwnerSnapshots(
  snapshots: Snapshot[],
  ownerPlatformNames: ReadonlySet<string>,
  assetsByTicker: ReadonlyMap<string, AssetGrouping>,
): Snapshot[] {
  const out: Snapshot[] = []
  for (const s of snapshots) {
    const d = deriveOwnerSnapshot(s, ownerPlatformNames, assetsByTicker)
    if (d) out.push(d)
  }
  return out
}

/**
 * One owner's intraday points: totals re-summed from `by_platform` over the
 * owner's platform names. Rows without `by_platform` (written before it
 * existed) are dropped — they cannot be split.
 */
export function deriveOwnerIntraday(
  rows: IntradaySnapshot[],
  ownerPlatformNames: ReadonlySet<string>,
): IntradaySnapshot[] {
  const out: IntradaySnapshot[] = []
  for (const row of rows) {
    if (!row.by_platform) continue
    let usd = BN_ZERO
    let tryVal = BN_ZERO
    const byPlatform: Record<string, { usd: number; try: number }> = {}
    for (const [name, v] of Object.entries(row.by_platform)) {
      if (!ownerPlatformNames.has(name)) continue
      usd = usd.plus(bn(v.usd))
      tryVal = tryVal.plus(bn(v.try))
      byPlatform[name] = v
    }
    out.push({
      ...row,
      total_usd: usd.toNumber(),
      total_try: tryVal.toNumber(),
      by_platform: byPlatform,
    })
  }
  return out
}

/** Ticker → grouping fields, for `deriveOwnerSnapshot`. */
export function assetGroupingByTicker(
  assets: readonly Pick<Asset, "ticker" | "category" | "tags">[],
): Map<string, AssetGrouping> {
  return new Map(assets.map((a) => [a.ticker, { category: a.category, tags: a.tags }]))
}
