import { useMemo } from "react"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useAssets } from "@/hooks/useAssets"
import { useDashboardHero, type HeroPoint } from "@/hooks/useDashboardHero"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import type { PnLSummary } from "@/hooks/usePnLSummary"
import { usePrices } from "@/hooks/usePrices"
import { homeDayIso } from "@/lib/config"
import { computeLifetimeMwrCumulativePct } from "@/lib/mwr"
import { computeRangeDrivers, type RangeDriver } from "@/lib/pnl/rangeDrivers"
import { dayInvestedUsd } from "@/next/home/dayInvested"
import type { NextRange } from "@/next/lib/ranges"

export interface HomeRange {
  points: HeroPoint[]
  /** P&L change over the range, USD; null when there is nothing to measure from. */
  changeUsd: number | null
  /** The range's MWR; null when it cannot be worked out. */
  pct: number | null
  /** The change from the range's start to a point (the chart is scrubbed). */
  at: (index: number) => { changeUsd: number; pct: number | null }
  drivers: RangeDriver[]
  /** Per point, net invested, USD (on 1D: see dayInvestedUsd). */
  investedUsd: number[]
}

/** Everything Home shows for the selected range, measured from one start. */
export function useHomeRange(range: NextRange, pnl: PnLSummary): HomeRange {
  const { rates } = useTransactionData()
  const { assets } = useAssets()
  const { rates: spot } = usePrices()
  const { snapshots, intradaySnapshots, transactions } = useOwnerScope()
  const hero = useDashboardHero({
    snapshots,
    intradaySnapshots,
    currentValueUsd: pnl.totalValueUsd,
    currentValueTry: pnl.totalValueTry,
    currentPnlUsd: pnl.totalPnlUsd,
    currentPnlTry: pnl.totalPnlTry,
    usdTry: spot?.usd_try ?? 0,
    viewMode: "pnl",
    timeRange: range,
    measure: "mwr",
  })

  const points = hero.chartData
  const startDate = points[0]?.date
  // One point is only "now": the range has no start to measure from.
  const measurable = points.length > 1

  const drivers = useMemo(
    () =>
      measurable && startDate
        ? computeRangeDrivers({
            timeRange: range, startDate, holdings: pnl.holdingPnLs,
            assets, snapshots, transactions, rates,
          }) ?? []
        : [],
    [measurable, startDate, range, pnl.holdingPnLs, assets, snapshots, transactions, rates],
  )

  return useMemo(() => {
    // The hero's MWR opens at the first snapshot. A range that starts before
    // it (All) covers the whole history, money included, so its percent is the
    // lifetime one: the Portfolio page's figure.
    const lifetime =
      range === "ALL" ||
      (range !== "1D" && !snapshots.some((s) => s.snapshot_date === startDate))
    const lifetimePct = (day: string, valueUsd: number) =>
      computeLifetimeMwrCumulativePct(
        transactions.filter((tx) => tx.date.slice(0, 10) <= day), rates, valueUsd, day,
      )
    const last = points.length - 1

    const investedUsd = range === "1D"
      ? dayInvestedUsd(points, pnl.totalValueUsd - hero.delta.usd, transactions, rates)
      : points.map((p) => p.compareUsd - p.valueUsd)

    const at = (index: number) => {
      const point = points[index]
      if (range === "1D") {
        const base = investedUsd[index]
        const changeUsd = point.compareUsd - base
        return { changeUsd, pct: base > 0 ? (changeUsd / base) * 100 : null }
      }
      return {
        changeUsd: point.valueUsd - points[0].valueUsd,
        pct: !lifetime
          ? point.twrPct
          : index === 0 ? 0 : lifetimePct(point.date, point.compareUsd),
      }
    }
    const endPct = lifetime
      ? computeLifetimeMwrCumulativePct(transactions, rates, pnl.totalValueUsd, homeDayIso())
      : range === "1D" ? hero.delta.pct : hero.twrEnd
    return {
      points,
      changeUsd: measurable ? hero.delta.usd : null,
      pct: measurable ? endPct : null,
      at: (index) => index === last
        ? { changeUsd: hero.delta.usd, pct: endPct }
        : at(index),
      drivers,
      investedUsd,
    }
  }, [range, snapshots, startDate, transactions, rates, points, pnl.totalValueUsd, measurable, hero, drivers])
}
