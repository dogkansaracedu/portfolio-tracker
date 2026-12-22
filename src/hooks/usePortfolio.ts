import { useMemo } from "react"
import { homeDayIso } from "@/lib/config"
import { useAssets } from "@/hooks/useAssets"
import { useHoldings } from "@/hooks/useHoldings"
import { usePrices } from "@/hooks/usePrices"
import { usePnL } from "@/hooks/usePnL"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import {
  buildSnapshotLookups,
  buildDailyReturnLookups,
  buildEnrichedAssets,
  nestCashEquivalentsUnderFiat,
  sortAssets,
  groupAssets,
} from "@/lib/portfolio/grouping"

// ─── Types ──────────────────────────────────────────────────────────

export interface EnrichedAsset {
  id: string
  name: string
  ticker: string
  category: string
  icon_url: string | null
  totalBalance: number
  holdings: {
    platformId: string
    platformName: string
    platformColor: string
    balance: number
  }[]
  currentPriceUsd: number
  currentPriceTry: number
  currentValueUsd: number
  currentValueTry: number
  /** FIFO cost basis of the lots held (GLOSSARY.md#fifo-lots-and-cost-basis).
   *  Feeds the history chart's cost line; the row shows paid cost instead. */
  costBasisUsd: number
  nativeCurrency: string | null
  /** Paid cost (GLOSSARY.md#paid-cost) = cost basis − held income, USD. */
  paidCostUsd: number
  /** Paid cost in the asset's own currency (e.g. ₺ for BIST), or null when
   *  the position spans currencies. Paired with `nativeCurrency`. */
  paidCostNative: number | null
  /** Gain (GLOSSARY.md#gain) = current value − paid cost, USD. */
  gainUsd: number
  /** Return on paid cost (GLOSSARY.md#return-on-paid-cost), %; null when paid
   *  cost ≤ 0 — the % is then absent, never zeroed. */
  returnOnPaidCostPct: number | null
  /** At-source tax accrued on this position's gain, in USD (0 unless the asset
   *  has at_source_tax_rate). After-tax gain = gainUsd − this. */
  taxAccrualUsd: number
  allocationPct: number
  /** Money-weighted daily return in USD (current − prev-snapshot − period cash). */
  dailyReturnUsd: number
  /** Daily return %, or null when there's no sensible base (denom <= 0). */
  dailyReturnPct: number | null
  /** Denominator the daily % is taken on (prev value + period invested); summed
   *  by group rollups. */
  dailyDenomUsd: number
  /** Funds/bonds nested under this fiat currency row (relate funds to fiat). */
  children?: EnrichedAsset[]
}

export interface AssetGroup {
  key: string
  label: string
  color?: string
  assets: EnrichedAsset[]
  totalValueUsd: number
  totalValueTry: number
  /** Σ of the group's row gains (incl. nested children), USD. */
  totalGainUsd: number
  dailyReturnUsd: number
  dailyReturnPct: number | null
}

export type GroupBy = "platform" | "category"
export type SortBy = "value" | "pnl" | "name"
export type ReturnMode = "total" | "daily"

interface UsePortfolioReturn {
  /** Largest first; by category, cash equivalents sit under their currency. */
  enrichedAssets: EnrichedAsset[]
  groups: AssetGroup[]
  loading: boolean
  /** False when there's no previous snapshot to diff against (daily shows "—"). */
  dailyReturnAvailable: boolean
}

// ─── Hook ───────────────────────────────────────────────────────────

/**
 * The held assets, grouped. A thin orchestrator: it wires the data sources to
 * the pure transforms in `lib/portfolio/grouping` (enrich → sort → group) and
 * memoizes the pipeline.
 */
export function usePortfolio(groupBy: GroupBy): UsePortfolioReturn {
  const { assets, loading: assetsLoading } = useAssets()
  const { loading: holdingsLoading } = useHoldings()
  const { prices, rates, loading: pricesLoading } = usePrices()
  // Holdings and snapshots follow the owner view (Component 22); usePnL
  // scopes the transactions the same way.
  const {
    holdings,
    snapshots,
    platformLabelByName,
    loading: scopeLoading,
  } = useOwnerScope()

  const {
    assetPnLs,
    holdingPnLs,
    totalCurrentValueUsd,
    transactions,
    rates: txRates,
    loading: pnlLoading,
  } = usePnL(holdings, prices)

  const loading =
    assetsLoading || holdingsLoading || pricesLoading || scopeLoading || pnlLoading
  const usdTryRate = rates?.usd_try ?? 0

  const activeAssets = useMemo(
    () => assets.filter((a) => a.is_active),
    [assets],
  )

  const snapshotLookups = useMemo(
    () => buildSnapshotLookups(snapshots, usdTryRate),
    [snapshots, usdTryRate],
  )

  const dailyReturnLookups = useMemo(
    () => buildDailyReturnLookups(snapshots, transactions, txRates, homeDayIso()),
    [snapshots, transactions, txRates],
  )

  const enrichedAssets = useMemo(
    () =>
      buildEnrichedAssets(activeAssets, {
        holdings,
        prices,
        assetPnLs,
        totalCurrentValueUsd,
        snapshotLookups,
        dailyReturnLookups,
      }),
    [
      activeAssets,
      holdings,
      prices,
      assetPnLs,
      totalCurrentValueUsd,
      snapshotLookups,
      dailyReturnLookups,
    ],
  )

  const nestedAssets = useMemo(
    // Nesting cash-equivalents (funds, stablecoins) under their fiat currency is
    // a currency view; it doesn't compose with the platform axis (they aren't
    // "in" a platform's cash row), so only nest for the non-platform groupings.
    () =>
      groupBy === "platform"
        ? enrichedAssets
        : nestCashEquivalentsUnderFiat(enrichedAssets),
    [enrichedAssets, groupBy],
  )

  const sortedAssets = useMemo(() => sortAssets(nestedAssets, "value"), [nestedAssets])

  const groups = useMemo(() => {
    const grouped = groupAssets(groupBy, sortedAssets, holdingPnLs, {
      snapshotLookups,
      dailyReturnLookups,
      totalCurrentValueUsd,
    })
    // Platform groups carry the platform name as label; show the owner-view
    // label instead (an unknown name comes back unchanged).
    return groupBy === "platform"
      ? grouped.map((g) => ({ ...g, label: platformLabelByName(g.label) }))
      : grouped
  }, [
    groupBy,
    sortedAssets,
    holdingPnLs,
    snapshotLookups,
    dailyReturnLookups,
    totalCurrentValueUsd,
    platformLabelByName,
  ])

  return {
    enrichedAssets: sortedAssets,
    groups,
    loading,
    dailyReturnAvailable: dailyReturnLookups.available,
  }
}
