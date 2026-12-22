import { bn, homeDayIso } from "@/lib/config"
import type { DisplayCurrency } from "@/lib/constants/currencies"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import { isoDayToUtcMs } from "@/lib/campaigns"
import type { AssetHistoryPoint } from "@/lib/portfolio/assetHistory"
import type { Transaction } from "@/types/database"

export interface AssetChart {
  times: number[]
  /** Position value in the display currency; null while nothing was held. */
  values: (number | null)[]
  /** Paid cost in the display currency; 0 while nothing was held. */
  cost: number[]
  /** The history point behind each position; null while nothing was held. */
  points: (AssetHistoryPoint | null)[]
  /** Positions to mark: where a buy or a sell shows up. */
  dots: number[]
}

/** What the lots held on that day cost, net of in-kind income still held: the
 *  base of the headline gain. */
export const paidCostUsd = (p: AssetHistoryPoint): number =>
  bn(p.costBasisUsd).minus(bn(p.heldIncomeUsd)).toNumber()

/** The asset's daily history as chart series. Past ₺ amounts use that day's own
 *  rate. A stretch the asset was not held becomes a gap, never a line. */
export function buildAssetChart(
  history: readonly AssetHistoryPoint[],
  transactions: readonly Pick<Transaction, "type" | "date">[],
  currency: DisplayCurrency,
): AssetChart {
  const chart: AssetChart = { times: [], values: [], cost: [], points: [], dots: [] }
  const days: string[] = []
  const inTry = currency === "TRY"

  for (const [i, p] of history.entries()) {
    if (i > 0 && p.flatBefore) {
      days.push(days[days.length - 1])
      chart.times.push(chart.times[chart.times.length - 1] + 1)
      chart.values.push(null)
      chart.cost.push(0)
      chart.points.push(null)
    }
    days.push(p.date)
    chart.times.push(isoDayToUtcMs(p.date))
    chart.values.push(inTry ? p.valueTry : p.valueUsd)
    chart.cost.push(inTry ? bn(paidCostUsd(p)).times(p.usdTry).toNumber() : paidCostUsd(p))
    chart.points.push(p)
  }
  if (days.length === 0) return chart

  const dots = new Set<number>()
  for (const tx of transactions) {
    const selling = tx.type === TRANSACTION_TYPES.SELL
    if (!selling && tx.type !== TRANSACTION_TYPES.BUY) continue
    const day = homeDayIso(new Date(tx.date))
    if (day < days[0]) continue
    // The first valuation that includes the trade. The one that closed the
    // position has none, so it goes on the last day it was still held.
    let at = days.findIndex((d) => d >= day)
    if (at < 0) at = days.length - 1
    else if (selling && chart.points[at - 1] === null) at -= 2
    dots.add(at)
  }
  chart.dots = [...dots].sort((a, b) => a - b)
  return chart
}
