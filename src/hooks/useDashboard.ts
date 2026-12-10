import { useMemo } from "react"
import { useAssets } from "@/hooks/useAssets"
import { usePrices } from "@/hooks/usePrices"
import { useSnapshots } from "@/hooks/useSnapshots"
import { useHoldings } from "@/hooks/useHoldings"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePnL } from "@/hooks/usePnL"
import { assetNativeCurrency } from "@/lib/constants/assets"
import {
  deriveAllocationSlices,
  type AllocationNode,
} from "@/lib/dashboard/allocation"
import {
  deriveStockExposure,
  EMPTY_STOCK_EXPOSURE,
  type StockExposureResult,
} from "@/lib/dashboard/exposure"
import { deriveTopMovers, type TopMover } from "@/lib/dashboard/topMovers"
import { useIndexConstituents } from "@/hooks/useIndexConstituents"
import type {
  Asset,
  Snapshot,
  IntradaySnapshot,
  SnapshotBreakdown,
} from "@/types/database"

// ─── Types ──────────────────────────────────────────────────────────

export interface PlatformAllocation {
  /** Key (snapshot by_platform) — never shown. */
  platformName: string
  /** What the card shows: the platform's label in the current owner view. */
  label: string
  color: string
  valueUsd: number
  valueTry: number
  percentage: number
}

export interface CurrencyAllocation {
  currency: string
  valueUsd: number
  valueTry: number
  percentage: number
}

export type { TopMover }

export interface DashboardData {
  totalValueUsd: number
  totalValueTry: number
  byAllocation: AllocationNode[]
  byPlatform: PlatformAllocation[]
  byCurrency: CurrencyAllocation[]
  topMovers: TopMover[]
  /** Per-stock exposure incl. ETF look-through (Component 20). Empty until
   *  the index constituents have loaded. */
  stockExposure: StockExposureResult
  snapshots: Snapshot[]
  /** Rolling-24h intraday (hourly) totals — feeds the hero's 1D view. */
  intradaySnapshots: IntradaySnapshot[]
  /** Latest USD/TRY rate, or 1 if unavailable. */
  usdTry: number
  loading: boolean
}

// ─── Helpers ────────────────────────────────────────────────────────

/**
 * Per-native-currency allocation from the snapshot's per-asset values. Each
 * by_asset entry is mapped to its asset's native currency (assetNativeCurrency)
 * and summed. Same ticker→asset join as deriveTopMovers.
 */
function deriveByCurrency(
  byAsset: SnapshotBreakdown["by_asset"],
  assets: Asset[],
  totalValueUsd: number,
): CurrencyAllocation[] {
  const assetByTicker = new Map<string, Asset>()
  for (const a of assets) assetByTicker.set(a.ticker, a)

  const acc = new Map<string, { usd: number; try: number }>()
  for (const e of byAsset) {
    const asset = assetByTicker.get(e.ticker)
    const currency = asset ? assetNativeCurrency(asset) : "USD"
    const cur = acc.get(currency) ?? { usd: 0, try: 0 }
    cur.usd += e.value_usd
    cur.try += e.value_try
    acc.set(currency, cur)
  }

  return [...acc.entries()]
    .map(([currency, v]) => ({
      currency,
      valueUsd: v.usd,
      valueTry: v.try,
      percentage: totalValueUsd > 0 ? (v.usd / totalValueUsd) * 100 : 0,
    }))
    .sort((a, b) => b.valueUsd - a.valueUsd)
}

// ─── Hook ───────────────────────────────────────────────────────────

/**
 * Dashboard data derived entirely from the latest snapshot's breakdown.
 *
 * Every aggregation (totals, allocation, by_platform, by_tag) is read from
 * the snapshot — never re-computed from `holdings × prices` on the client.
 * This eliminates the duplicated math that produced bugs like the dashboard
 * P&L disagreeing with the portfolio P&L (commit 3a3cc45). The snapshot is
 * the single source of truth; freshness is the responsibility of whatever
 * keeps it written (cron + on-load refresh).
 *
 * Top movers' cost side comes from the P&L engine (usePnL) — the same
 * per-asset cost basis and held income the Portfolio row reads.
 *
 * Follows the owner view (Component 22): snapshots, intraday points and
 * holdings are the scoped ones, so an owner's breakdowns come from their
 * derived snapshot. The household view gets the stored rows untouched.
 */
export function useDashboard(): DashboardData {
  const { assets, loading: assetsLoading } = useAssets()
  const { prices, rates, loading: pricesLoading } = usePrices()
  const { loading: snapshotsLoading } = useSnapshots()
  const { loading: holdingsLoading } = useHoldings()
  const {
    snapshots,
    intradaySnapshots,
    holdings,
    platformLabelByName,
    loading: scopeLoading,
  } = useOwnerScope()
  const { assetPnLs, loading: pnlLoading } = usePnL(holdings, prices)
  const constituents = useIndexConstituents()

  // Wait for the index lists too, so the Stock exposure card renders with the
  // rest of the grid instead of popping in and reflowing it.
  const loading =
    assetsLoading ||
    pricesLoading ||
    snapshotsLoading ||
    holdingsLoading ||
    scopeLoading ||
    pnlLoading ||
    constituents === null
  const usdTry = rates?.usd_try ?? 1

  const latest: Snapshot | undefined = snapshots[snapshots.length - 1]

  const result = useMemo((): Omit<
    DashboardData,
    "snapshots" | "intradaySnapshots" | "usdTry" | "loading"
  > => {
    const empty = {
      totalValueUsd: 0,
      totalValueTry: 0,
      byAllocation: [],
      byPlatform: [],
      byCurrency: [],
      topMovers: [],
      stockExposure: EMPTY_STOCK_EXPOSURE,
    }

    if (!latest || !latest.breakdown) return empty

    const breakdown = latest.breakdown
    const totalValueUsd = Number(latest.total_usd ?? 0)
    const totalValueTry = Number(latest.total_try ?? 0)

    // Allocation donut: re-derive hierarchical slices from `by_asset` (cash /
    // PPF funds / stablecoins collapse into one fiat node, split by currency)
    // rather than reading the flat `by_category` split. See lib/dashboard/allocation.
    const byAllocation = deriveAllocationSlices(
      breakdown.by_asset,
      assets,
      totalValueUsd,
    )

    const byPlatform: PlatformAllocation[] = Object.entries(breakdown.by_platform)
      .map(([platformName, vals]) => ({
        platformName,
        label: platformLabelByName(platformName),
        color: vals.color,
        valueUsd: vals.usd,
        valueTry: vals.try,
        percentage: vals.pct,
      }))
      .sort((a, b) => b.valueUsd - a.valueUsd)

    const topMovers = deriveTopMovers(breakdown.by_asset, assets, assetPnLs)

    const byCurrency = deriveByCurrency(breakdown.by_asset, assets, totalValueUsd)

    const stockExposure = constituents
      ? deriveStockExposure(breakdown.by_asset, assets, constituents, totalValueUsd)
      : EMPTY_STOCK_EXPOSURE

    return {
      totalValueUsd,
      totalValueTry,
      byAllocation,
      byPlatform,
      byCurrency,
      topMovers,
      stockExposure,
    }
  }, [latest, assets, assetPnLs, constituents, platformLabelByName])

  return { ...result, snapshots, intradaySnapshots, usdTry, loading }
}
