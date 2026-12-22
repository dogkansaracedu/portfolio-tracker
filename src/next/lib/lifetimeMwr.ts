import { computeLifetimeMwrCumulativePct } from "@/lib/mwr"
import type { NextRange } from "@/next/lib/ranges"
import type { ExchangeRate, Snapshot, Transaction } from "@/types/database"

/** Whether a range covers the whole history: All, or one that starts before
 *  the first snapshot. The hero's MWR opens at that snapshot, so there the
 *  range's MWR is the lifetime one: the Portfolio page's figure. */
export function coversLifetime(
  range: NextRange,
  /** The day the hero's chart starts on. */
  startDate: string | undefined,
  snapshots: readonly Snapshot[],
): boolean {
  return (
    range === "ALL" ||
    (range !== "1D" && !snapshots.some((s) => s.snapshot_date === startDate))
  )
}

/** Lifetime MWR as it stood on a day, given the portfolio's value then. */
export function lifetimeMwrOn(
  day: string,
  valueUsd: number,
  transactions: readonly Transaction[],
  rates: ExchangeRate[],
): number | null {
  return computeLifetimeMwrCumulativePct(
    transactions.filter((tx) => tx.date.slice(0, 10) <= day), rates, valueUsd, day,
  )
}
