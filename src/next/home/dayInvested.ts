import type { HeroPoint } from "@/hooks/useDashboardHero"
import { bn } from "@/lib/config"
import { applyTxToInvested } from "@/lib/performance"
import type { ExchangeRate, Transaction } from "@/types/database"

/**
 * What each hourly point is measured against on 1D, USD: yesterday's close
 * plus the net cash put in by then. An hourly total is valued on the ledger as
 * it stood at that hour, so a transaction counts from the moment it was
 * entered. (The hero spreads a deposit evenly over the day instead, which
 * would draw it as a loss until the hour it arrived.)
 */
export function dayInvestedUsd(
  points: readonly Pick<HeroPoint, "dateMs">[],
  /** Live value − Today. */
  investedNowUsd: number,
  transactions: readonly Transaction[],
  rates: ExchangeRate[],
): number[] {
  const first = points[0]?.dateMs ?? 0
  const recent = transactions
    .map((tx) => ({ tx, enteredMs: new Date(tx.created_at).getTime() }))
    .filter(({ enteredMs }) => enteredMs > first)
  return points.map(({ dateMs }, i) => {
    if (i === points.length - 1) return investedNowUsd
    const later = recent
      .filter(({ enteredMs }) => enteredMs > dateMs)
      .reduce((sum, { tx }) => applyTxToInvested(tx, rates, sum), bn(0))
    return bn(investedNowUsd).minus(later).toNumber()
  })
}
