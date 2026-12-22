import { bn, BN_HUNDRED } from "@/lib/config"
import {
  computePnLTimeSeries,
  computeTWRSeries,
  sortSnapshotsAsc,
  withLivePoint,
} from "@/lib/performance"
import type { ExchangeRate, Snapshot, Transaction } from "@/types/database"

export interface MonthGain {
  /** "2026-08" */
  month: string
  /** The month's P&L change in USD, deposits excluded; null = not valued. */
  gainUsd: number | null
  /** The month's time-weighted return, %; null = not valued. */
  returnPct: number | null
}

interface Args {
  snapshots: Snapshot[]
  transactions: Transaction[]
  rates: ExchangeRate[]
  /** The live "now": the same value and Total P&L the headline shows. */
  live: { date: string; valueUsd: number; pnlUsd: number }
  months?: number
}

const monthOf = (day: string) => day.slice(0, 7)

/** The `count` months ending with the one `day` falls in, oldest first. */
function monthsUntil(day: string, count: number): string[] {
  const year = Number(day.slice(0, 4))
  const month = Number(day.slice(5, 7)) - 1
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(year, month - (count - 1 - i), 1)).toISOString().slice(0, 7),
  )
}

/**
 * Gain per calendar month, from month end to month end; the current month runs
 * to now. The months tile the span, so their money adds up to the P&L change
 * over it, and their percents chain to its TWR.
 *
 * A month without a valuation has no figure of its own: it is null, and the
 * next valued month carries what happened since. The month history begins in is
 * measured from the first valuation, or from zero when the portfolio itself
 * began that month.
 */
export function monthlyGains({
  snapshots, transactions, rates, live, months = 12,
}: Args): MonthGain[] {
  const pnl = withLivePoint(
    computePnLTimeSeries(snapshots, transactions, rates).map((p) => ({
      date: p.date, pnlUsd: p.pnlUsd,
    })),
    { date: live.date, pnlUsd: live.pnlUsd },
    (p) => p.date,
  )
  // Same days in the same order as `pnl`, so both are read by index.
  const twr = computeTWRSeries(
    withLivePoint(
      sortSnapshotsAsc(snapshots),
      { snapshot_date: live.date, total_usd: live.valueUsd } as Snapshot,
      (s) => s.snapshot_date,
    ),
    transactions,
    rates,
  ).points

  const lastOfMonth = new Map<string, number>()
  pnl.forEach((p, i) => lastOfMonth.set(monthOf(p.date), i))
  const firstMonth = monthOf(pnl[0].date)
  const beganIn = transactions.length
    ? monthOf(transactions.reduce((min, t) => (t.date < min ? t.date : min), transactions[0].date))
    : null

  const growth = (i: number) => bn(twr[i].cumulativePct).div(BN_HUNDRED).plus(1)

  return monthsUntil(live.date, months).map((month) => {
    const end = lastOfMonth.get(month)
    if (end === undefined) return { month, gainUsd: null, returnPct: null }

    let open = end
    while (open > 0 && monthOf(pnl[open].date) === month) open--
    const fromZero = month === firstMonth && beganIn === month
    const base = growth(open)
    return {
      month,
      gainUsd: fromZero
        ? pnl[end].pnlUsd
        : open === end
          ? null
          : bn(pnl[end].pnlUsd).minus(pnl[open].pnlUsd).toNumber(),
      returnPct:
        open === end || !base.gt(0)
          ? null
          : growth(end).div(base).minus(1).times(BN_HUNDRED).toNumber(),
    }
  })
}
