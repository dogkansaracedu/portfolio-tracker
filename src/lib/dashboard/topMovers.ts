import { bn, BN_ZERO } from "@/lib/config"
import { computePositionGain } from "@/lib/pnl/heldIncome"
import type { AssetPnL } from "@/lib/pnl/types"
import type { Asset, SnapshotBreakdown } from "@/types/database"

export interface TopMover {
  assetId: string
  ticker: string
  name: string
  category: string
  icon_url: string | null
  /** Gain (GLOSSARY.md#gain) = value − paid cost, USD. */
  gainUsd: number
  /** Return on paid cost, %; null when paid cost ≤ 0. */
  returnOnPaidCostPct: number | null
  currentValueUsd: number
}

/** How many movers the card lists. */
const TOP_MOVERS_LIMIT = 5

/**
 * Top movers: the snapshot's per-asset value (summed across platforms) against
 * the P&L engine's per-asset cost basis and held income — the exact figures the
 * Portfolio row and Asset Detail read. The cost side is never re-derived here:
 * FIFO is per (asset, platform), and a hand-rolled run over an asset's mixed
 * platform history consumes the wrong platform's lots.
 *
 * An asset the engine has no row for (no current holding) is skipped: there
 * is no held position to show a gain on.
 */
export function deriveTopMovers(
  byAsset: SnapshotBreakdown["by_asset"],
  assets: Asset[],
  assetPnLs: AssetPnL[],
): TopMover[] {
  if (byAsset.length === 0) return []

  const valueByTicker = new Map<string, ReturnType<typeof bn>>()
  for (const entry of byAsset) {
    const cur = valueByTicker.get(entry.ticker) ?? BN_ZERO
    valueByTicker.set(entry.ticker, cur.plus(bn(entry.value_usd)))
  }

  const assetByTicker = new Map<string, Asset>()
  for (const a of assets) assetByTicker.set(a.ticker, a)

  const pnlByAssetId = new Map<string, AssetPnL>()
  for (const p of assetPnLs) pnlByAssetId.set(p.assetId, p)

  const movers: TopMover[] = []
  for (const [ticker, currentValueUsd] of valueByTicker) {
    const asset = assetByTicker.get(ticker)
    if (!asset) continue
    if (asset.category === "fiat") continue // fiat has no meaningful P&L
    const pnl = pnlByAssetId.get(asset.id)
    if (!pnl) continue

    const gain = computePositionGain(
      pnl.costBasisUsd,
      currentValueUsd,
      pnl.heldIncomeUsd,
    )

    movers.push({
      assetId: asset.id,
      ticker,
      name: asset.name,
      category: asset.category,
      icon_url: asset.icon_url,
      gainUsd: gain.gainUsd.toNumber(),
      returnOnPaidCostPct: gain.returnOnPaidCostPct?.toNumber() ?? null,
      currentValueUsd: currentValueUsd.toNumber(),
    })
  }

  movers.sort((a, b) => Math.abs(b.gainUsd) - Math.abs(a.gainUsd))
  return movers.slice(0, TOP_MOVERS_LIMIT)
}
