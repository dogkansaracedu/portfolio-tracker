import type { HeroMeasure, HeroPoint } from "@/hooks/useDashboardHero"
import { bn, BN_HUNDRED } from "@/lib/config"
import { computeLifetimeMwrCumulativePct, computeWhatIfIndexLifetimeMwrPcts } from "@/lib/mwr"
import { coversLifetime, lifetimeMwrOn } from "@/next/lib/lifetimeMwr"
import type { NextRange } from "@/next/lib/ranges"
import type { BenchmarkPrice, ExchangeRate, Snapshot, Transaction } from "@/types/database"

type Percents = (number | null)[]

/** A measure's own line and the index over the same period, per chart point. */
interface Lane {
  own: Percents
  index: Percents
}

export interface Race extends Record<HeroMeasure, Lane> {
  /** False when MWR reaches further back than TWR can: their difference would
   *  not be timing. */
  samePeriod: boolean
}

interface Args {
  range: NextRange
  /** The hero's points per measure: the same days in both. */
  twr: readonly HeroPoint[]
  mwr: readonly HeroPoint[]
  snapshots: Snapshot[]
  transactions: Transaction[]
  rates: ExchangeRate[]
  indexSeries: BenchmarkPrice[]
}

/** A cumulative % series measured again from its value at `from`. */
function rebase(points: readonly HeroPoint[], from: number): Percents {
  const base = bn(points[from]?.benchmarkPct).div(BN_HUNDRED).plus(1)
  return points.map((p, i) =>
    i < from || !base.gt(0)
      ? null
      : bn(p.benchmarkPct).div(BN_HUNDRED).plus(1).div(base).minus(1).times(BN_HUNDRED).toNumber(),
  )
}

/**
 * The two returns and what each is compared with. Usually the hero's lines as
 * they are. When the range reaches back before the first snapshot:
 * - MWR is the lifetime figure, against the same money put into the index over
 *   that same lifetime;
 * - TWR has no value until the first snapshot, so it and the index's own
 *   return both start there.
 */
export function buildRace({
  range, twr, mwr, snapshots, transactions, rates, indexSeries,
}: Args): Race {
  const hasIndex = indexSeries.length > 0
  const none: Percents = twr.map(() => null)

  if (!coversLifetime(range, twr[0]?.date, snapshots)) {
    const lane = (points: readonly HeroPoint[]): Lane => ({
      own: points.map((p) => p.twrPct),
      index: hasIndex ? points.map((p) => p.benchmarkPct) : none,
    })
    return { twr: lane(twr), mwr: lane(mwr), samePeriod: true }
  }

  const days = twr.map((p) => p.date)
  const last = days.length - 1
  const firstValued = snapshots.reduce<string | null>(
    (min, s) => (min === null || s.snapshot_date < min ? s.snapshot_date : min), null,
  )
  const from = firstValued === null ? last : days.findIndex((d) => d >= firstValued)
  const lifetime: Percents = mwr.map((p, i) => {
    if (i === 0 && p.compareUsd === 0) return 0
    // The end is the Portfolio page's own call, so the two cannot differ.
    return i === last
      ? computeLifetimeMwrCumulativePct(transactions, rates, p.compareUsd, p.date)
      : lifetimeMwrOn(p.date, p.compareUsd, transactions, rates)
  })
  const lifetimeIndex = hasIndex
    ? computeWhatIfIndexLifetimeMwrPcts(days, transactions, rates, indexSeries)
        .map((pct, i) => (i === 0 && mwr[0].compareUsd === 0 ? 0 : pct))
    : none

  return {
    twr: {
      own: twr.map((p, i) => (i < from ? null : p.twrPct)),
      index: hasIndex ? rebase(twr, from) : none,
    },
    mwr: { own: lifetime, index: lifetimeIndex },
    samePeriod:
      firstValued !== null && !transactions.some((tx) => tx.date.slice(0, 10) < firstValued),
  }
}
