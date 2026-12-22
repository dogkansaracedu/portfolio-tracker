import type BigNumber from "bignumber.js"
import { bn, homeDayIso } from "@/lib/config"
import type { TimeRange } from "@/lib/performance"
import { computeDailyReturn } from "@/lib/pnl/daily"
import type { HoldingPnL } from "@/lib/pnl/types"
import {
  buildDailyReturnLookups,
  buildReturnLookups,
  type DailyReturnLookups,
} from "@/lib/portfolio/grouping"
import type { ExchangeRate, Snapshot, Transaction } from "@/types/database"

export interface RangeDriver {
  ticker: string
  /** P&L change over the range, deposits excluded, USD. */
  changeUsd: BigNumber
}

export interface RangeDriversInput {
  timeRange: TimeRange
  /** The date the hero's series starts on (`chartData[0].date`), so both
   *  measure from the same snapshot. Ignored on 1D, which has its own rule. */
  startDate: string
  /** Live values, per (asset, platform). */
  holdings: readonly Pick<HoldingPnL, "assetId" | "ticker" | "currentValueUsd">[]
  assets: readonly { id: string; ticker: string }[]
  snapshots: Snapshot[]
  transactions: Transaction[]
  rates: ExchangeRate[]
  /** Home-local day; only 1D reads it. */
  today?: string
}

function lookupsFor(input: RangeDriversInput): DailyReturnLookups | null {
  const { timeRange, startDate, snapshots, transactions, rates } = input
  if (timeRange === "1D") {
    const daily = buildDailyReturnLookups(
      snapshots, transactions, rates, input.today ?? homeDayIso(),
    )
    return daily.available ? daily : null
  }
  const start = snapshots.find((s) => s.snapshot_date === startDate)
  // No snapshot on the start date = the hero's $0 anchor, before the first
  // transaction: nothing was held. A snapshot without rows cannot be split.
  const openingRows = start ? start.breakdown?.by_asset : []
  if (!openingRows) return null
  // The P&L series' own rule: a transaction dated on the snapshot's day is
  // already inside that snapshot.
  const since = transactions.filter((tx) => tx.date.slice(0, 10) > startDate)
  return buildReturnLookups(openingRows, since, rates)
}

/**
 * What moved the portfolio over a range: every asset's value now − value at
 * the range's start − net cash put into it since. All of them together add up
 * to the hero's P&L change for the same range. Largest move first. Null when
 * the start cannot be split by asset.
 *
 * Keyed by ticker, because snapshot rows are: two assets sharing a ticker come
 * out as one entry. An asset sold during the range counts as 0 now, a new one
 * as 0 at the start.
 */
export function computeRangeDrivers(input: RangeDriversInput): RangeDriver[] | null {
  const lookups = lookupsFor(input)
  if (!lookups) return null

  const tickerById = new Map(input.assets.map((a) => [a.id, a.ticker]))
  for (const h of input.holdings) tickerById.set(h.assetId, h.ticker)

  const now = new Map<string, BigNumber>()
  for (const h of input.holdings) {
    now.set(h.ticker, bn(now.get(h.ticker)).plus(h.currentValueUsd))
  }
  const invested = new Map<string, BigNumber>()
  for (const [assetId, usd] of lookups.investedByAsset) {
    const ticker = tickerById.get(assetId) ?? assetId
    invested.set(ticker, bn(invested.get(ticker)).plus(bn(usd)))
  }

  const tickers = new Set([
    ...now.keys(), ...lookups.prevValueByTicker.keys(), ...invested.keys(),
  ])
  return [...tickers]
    .map((ticker) => ({
      ticker,
      changeUsd: computeDailyReturn({
        currentValueUsd: bn(now.get(ticker)),
        prevValueUsd: bn(lookups.prevValueByTicker.get(ticker)),
        periodInvestedUsd: bn(invested.get(ticker)),
      }).dailyReturnUsd,
    }))
    .sort((a, b) => b.changeUsd.abs().comparedTo(a.changeUsd.abs()) ?? 0)
}
