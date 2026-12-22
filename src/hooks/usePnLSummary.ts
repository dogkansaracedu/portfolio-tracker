import { useMemo } from "react"
import { bn } from "@/lib/config"
import { useHoldings } from "@/hooks/useHoldings"
import { usePrices } from "@/hooks/usePrices"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePnL, type PnLScopeOptions } from "@/hooks/usePnL"
import { summarizePnLTotals } from "@/lib/pnl/totals"
import type { HoldingPnL } from "@/lib/pnl/types"

export interface PnLSummary {
  totalValueUsd: number
  totalValueTry: number
  totalUnrealizedPnlUsd: number
  totalRealizedPnlUsd: number
  totalIncomeUsd: number
  totalPnlUsd: number
  totalPnlTry: number
  /** What the totals add up from, per (asset, platform). */
  holdingPnLs: HoldingPnL[]
  loading: boolean
}

/**
 * Shared current-day P&L surface for the Portfolio summary and Dashboard hero.
 * Built on usePnL: unrealized (current holdings) + realized (full history).
 * The Dashboard chart stays snapshot-derived; only the "now" figure uses this.
 * Follows the owner view unless `household` is set (holdings and
 * transactions switch together).
 */
export function usePnLSummary(options: PnLScopeOptions = {}): PnLSummary {
  const { holdings: rawHoldings, loading: holdingsLoading } = useHoldings()
  const { holdings: scopedHoldings } = useOwnerScope()
  const holdings = options.household ? rawHoldings : scopedHoldings
  const { prices, rates, loading: pricesLoading } = usePrices()
  const {
    holdingPnLs,
    totalCurrentValueUsd,
    totalUnrealizedPnlUsd,
    totalRealizedPnlUsd,
    totalIncomeUsd,
    totalInvestedUsd,
    loading: pnlLoading,
  } = usePnL(holdings, prices, options)

  const usdTry = rates?.usd_try ?? 0

  return useMemo(() => {
    const { totalPnlUsd } = summarizePnLTotals({
      totalCurrentValueUsd,
      totalInvestedUsd,
    })
    const rate = bn(usdTry)
    return {
      totalValueUsd: totalCurrentValueUsd.toNumber(),
      totalValueTry: totalCurrentValueUsd.times(rate).toNumber(),
      totalUnrealizedPnlUsd: totalUnrealizedPnlUsd.toNumber(),
      totalRealizedPnlUsd: totalRealizedPnlUsd.toNumber(),
      totalIncomeUsd: totalIncomeUsd.toNumber(),
      totalPnlUsd: totalPnlUsd.toNumber(),
      totalPnlTry: totalPnlUsd.times(rate).toNumber(),
      holdingPnLs,
      loading: holdingsLoading || pricesLoading || pnlLoading,
    }
  }, [
    holdingPnLs,
    totalCurrentValueUsd,
    totalUnrealizedPnlUsd,
    totalRealizedPnlUsd,
    totalIncomeUsd,
    totalInvestedUsd,
    usdTry,
    holdingsLoading,
    pricesLoading,
    pnlLoading,
  ])
}
