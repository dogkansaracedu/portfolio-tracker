import { describe, expect, it } from "vitest"
import type { HeroPoint } from "@/hooks/useDashboardHero"
import { computeLifetimeMwrCumulativePct } from "@/lib/mwr"
import type { BenchmarkPrice, Snapshot, Transaction } from "@/types/database"
import { buildRace } from "./race"

const deposit = (date: string, total_cost: number) =>
  ({
    id: date, type: "transfer_in", date: `${date}T10:00:00Z`, amount: total_cost,
    unit_price: 1, total_cost, price_currency: "USD", fee: null, linked_tx_id: null,
  }) as unknown as Transaction
const point = (date: string, value: number, pct: number, benchmarkPct: number) =>
  ({ date, compareUsd: value, twrPct: pct, benchmarkPct }) as HeroPoint
const snap = (snapshot_date: string) => ({ snapshot_date }) as Snapshot
const close = (date: string, close_usd: number) => ({ date, close_usd }) as BenchmarkPrice

// Money in January, first snapshot in June.
const points = [
  point("2025-01-01", 0, 0, 0), point("2025-06-01", 1100, 0, 10), point("2026-01-01", 1210, 10, 21),
]
const base = {
  range: "ALL" as const, twr: points, mwr: points, rates: [],
  transactions: [deposit("2025-01-02", 1000)],
  snapshots: [snap("2025-06-01")],
  indexSeries: [close("2025-01-01", 100), close("2025-06-01", 110), close("2026-01-01", 121)],
}

describe("buildRace, history older than the first snapshot", () => {
  const race = buildRace(base)

  it("ends MWR on the Portfolio page's lifetime figure", () => {
    expect(race.mwr.own[2]).toBe(
      computeLifetimeMwrCumulativePct(base.transactions, [], 1210, "2026-01-01"))
    expect(race.mwr.own[2]).toBeCloseTo(21, 1)
  })
  it("compares it with the same money in the index over the same lifetime", () => {
    // Bought at 100 in January, worth 121 now.
    expect(race.mwr.index[2]).toBeCloseTo(21, 1)
  })
  it("starts TWR and the index's own return at the first snapshot", () => {
    expect(race.twr.own).toEqual([null, 0, 10])
    expect(race.twr.index[0]).toBeNull()
    expect(race.twr.index[1]).toBe(0)
    expect(race.twr.index[2]).toBeCloseTo(10, 6)
  })
  it("says the periods differ", () => expect(race.samePeriod).toBe(false))
})

describe("buildRace, otherwise", () => {
  it("shares one period when the first snapshot is from the first day", () => {
    expect(buildRace({ ...base, transactions: [deposit("2025-06-01", 1000)] }).samePeriod).toBe(true)
  })
  it("keeps the hero's lines when the range starts on a snapshot", () => {
    const race = buildRace({ ...base, range: "1M", twr: points.slice(1), mwr: points.slice(1) })
    expect(race.samePeriod).toBe(true)
    expect(race.mwr).toEqual({ own: [0, 10], index: [10, 21] })
  })
  it("has no index without its prices", () => {
    const race = buildRace({ ...base, indexSeries: [] })
    expect([...race.twr.index, ...race.mwr.index].every((v) => v === null)).toBe(true)
  })
})
