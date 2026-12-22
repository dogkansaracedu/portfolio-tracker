import { useMemo, useState } from "react"
import { usePersistedState } from "@/hooks/usePersistedState"
import { bn, homeDayIso } from "@/lib/config"
import { DEFAULT_GROUP_BY, GROUP_BY_KEY, RETURN_MODE_KEY } from "@/lib/constants/portfolio"
import { useAssets } from "@/hooks/useAssets"
import { useHoldings } from "@/hooks/useHoldings"
import { usePrices } from "@/hooks/usePrices"
import { usePnL } from "@/hooks/usePnL"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { summarizePnLTotals } from "@/lib/pnl/totals"
import { computeLifetimeMwrCumulativePct } from "@/lib/mwr"
import {
  buildSnapshotLookups,
  buildDailyReturnLookups,
  buildEnrichedAssets,
  nestCashEquivalentsUnderFiat,
  filterAssetsBySearch,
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
  enrichedAssets: EnrichedAsset[]
  groups: AssetGroup[]
  totalValueUsd: number
  totalValueTry: number
  totalCostBasisUsd: number
  totalUnrealizedPnlUsd: number
  totalUnrealizedPnlPct: number
  totalRealizedPnlUsd: number
  totalIncomeUsd: number
  totalPnlUsd: number
  /** Lifetime cumulative money-weighted (XIRR) return % — the headline %
   *  companion to the P&L dollars; null when the solver has no answer. */
  totalMwrPct: number | null
  heldAssetCount: number
  loading: boolean
  error: string | null
  search: string
  setSearch: (value: string) => void
  groupBy: GroupBy
  setGroupBy: (value: GroupBy) => void
  sortBy: SortBy
  setSortBy: (value: SortBy) => void
  returnMode: ReturnMode
  setReturnMode: (value: ReturnMode) => void
  /** False when there's no previous snapshot to diff against (daily shows "—"). */
  dailyReturnAvailable: boolean
  refetch: () => Promise<void>
}

// ─── Hook ───────────────────────────────────────────────────────────

/**
 * Portfolio-page view model. A thin orchestrator: it wires data sources and UI
 * state to the pure transforms in `lib/portfolio/grouping` (enrich → filter →
 * sort → group) and the shared money-weighted totals. The number-crunching
 * lives in those pure functions; this hook just memoizes the pipeline.
 *
 * `fixed` pins a view choice for a page that offers no control for it; the
 * stored choice is then neither used nor changed.
 */
export function usePortfolio(
  fixed: { groupBy?: GroupBy; sortBy?: SortBy } = {},
): UsePortfolioReturn {
  const { assets, loading: assetsLoading, error, refetch: refetchAssets } = useAssets()
  const { loading: holdingsLoading, refetch: refetchHoldings } = useHoldings()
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
    totalCostBasisUsd,
    totalCurrentValueUsd,
    totalUnrealizedPnlUsd,
    totalRealizedPnlUsd,
    totalIncomeUsd,
    totalInvestedUsd,
    transactions,
    rates: txRates,
    loading: pnlLoading,
  } = usePnL(holdings, prices)

  // Search is per-visit (a stale filter would hide the portfolio on arrival);
  // the three view choices persist, the way the dashboard hero's do — they are
  // how the owner reads the table, not a transient query.
  const [search, setSearch] = useState("")
  const [storedGroupBy, setGroupBy] = usePersistedState<GroupBy>(
    GROUP_BY_KEY,
    DEFAULT_GROUP_BY,
  )
  const [storedSortBy, setSortBy] = usePersistedState<SortBy>(
    "portfolio.sortBy",
    "value",
  )
  const [returnMode, setReturnMode] = usePersistedState<ReturnMode>(
    RETURN_MODE_KEY,
    "total",
  )
  const groupBy = fixed.groupBy ?? storedGroupBy
  const sortBy = fixed.sortBy ?? storedSortBy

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

  const filteredAssets = useMemo(
    () => filterAssetsBySearch(nestedAssets, search),
    [nestedAssets, search],
  )

  const sortedAssets = useMemo(
    () => sortAssets(filteredAssets, sortBy),
    [filteredAssets, sortBy],
  )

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

  const totalValueTry = totalCurrentValueUsd.times(bn(usdTryRate)).toNumber()
  const totalUnrealizedPnlPct = totalCostBasisUsd.isZero()
    ? 0
    : totalUnrealizedPnlUsd.div(totalCostBasisUsd).times(100).toNumber()

  // Total P&L = current value − net invested (money-weighted), shared with the
  // Dashboard via summarizePnLTotals so both pages show the identical dollars.
  const { totalPnlUsd: totalPnlUsdBn } = summarizePnLTotals({
    totalCurrentValueUsd,
    totalInvestedUsd,
  })

  // Headline %: lifetime cumulative money-weighted (XIRR) return — the same
  // lens as the per-asset return %, over the portfolio's external flows.
  const totalMwrPct = useMemo(
    () =>
      computeLifetimeMwrCumulativePct(
        transactions,
        txRates,
        totalCurrentValueUsd.toNumber(),
        homeDayIso(),
      ),
    [transactions, txRates, totalCurrentValueUsd],
  )

  const refetch = async () => {
    await Promise.all([refetchAssets(), refetchHoldings()])
  }

  return {
    enrichedAssets: sortedAssets,
    groups,
    totalValueUsd: totalCurrentValueUsd.toNumber(),
    totalValueTry,
    totalCostBasisUsd: totalCostBasisUsd.toNumber(),
    totalUnrealizedPnlUsd: totalUnrealizedPnlUsd.toNumber(),
    totalUnrealizedPnlPct,
    totalRealizedPnlUsd: totalRealizedPnlUsd.toNumber(),
    totalIncomeUsd: totalIncomeUsd.toNumber(),
    totalPnlUsd: totalPnlUsdBn.toNumber(),
    totalMwrPct,
    heldAssetCount: enrichedAssets.length,
    loading,
    error,
    search,
    setSearch,
    groupBy,
    setGroupBy,
    sortBy,
    setSortBy,
    returnMode,
    setReturnMode,
    dailyReturnAvailable: dailyReturnLookups.available,
    refetch,
  }
}
