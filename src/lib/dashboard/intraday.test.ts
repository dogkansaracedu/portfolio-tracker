import { describe, it, expect } from "vitest"
import { buildIntradaySeries, dropStaleIntraday, type LedgerWrite } from "./intraday"
import {
  buildDailyReturnLookups,
  computePortfolioDailyReturn,
} from "@/lib/portfolio/grouping"
import { snapshot } from "@/lib/pnl/test-fixtures"
import { bn } from "@/lib/config"
import { NOW_LABEL } from "@/lib/constants/app"
import type { IntradaySnapshot } from "@/types/database"

function snap(captured_at: string, total_usd: number, total_try: number): IntradaySnapshot {
  return { id: captured_at, user_id: "u", captured_at, total_usd, total_try }
}

describe("buildIntradaySeries", () => {
  it("positions points by captured_at epoch ms and appends the live now point", () => {
    const intraday = [
      snap("2026-06-15T07:00:00Z", 1000, 34000),
      snap("2026-06-15T08:00:00Z", 1010, 34340),
    ]
    const nowMs = new Date("2026-06-15T08:30:00Z").getTime()
    const r = buildIntradaySeries({ intraday, nowUsd: 1020, nowTry: 34680, nowMs })

    expect(r.points).toHaveLength(3)
    expect(r.points[0].dateMs).toBe(new Date("2026-06-15T07:00:00Z").getTime())
    expect(r.points[2].dateMs).toBe(nowMs)
    expect(r.points[2].label).toBe(NOW_LABEL)
    expect(r.points[2].valueUsd).toBe(1020)
  })

  it("computes twrPct as cumulative % change from the first point", () => {
    const intraday = [
      snap("2026-06-15T07:00:00Z", 1000, 34000),
      snap("2026-06-15T08:00:00Z", 1100, 37400),
    ]
    const nowMs = new Date("2026-06-15T08:00:00Z").getTime()
    const r = buildIntradaySeries({ intraday, nowUsd: 1100, nowTry: 37400, nowMs })

    expect(r.points[0].twrPct).toBeCloseTo(0, 6)
    // last historical point is +10% from start; now coincides so dedupes
    expect(r.points[r.points.length - 1].twrPct).toBeCloseTo(10, 6)
    expect(r.twrEnd).toBeCloseTo(10, 6)
    expect(r.deltaUsd).toBeCloseTo(100, 6)
    expect(r.deltaPct).toBeCloseTo(10, 6)
  })

  it("dedupes the now point when it coincides with the last captured point", () => {
    const intraday = [snap("2026-06-15T08:00:00Z", 1000, 34000)]
    const nowMs = new Date("2026-06-15T08:00:00Z").getTime()
    const r = buildIntradaySeries({ intraday, nowUsd: 1000, nowTry: 34000, nowMs })
    // one historical + now at same ms → collapse to a single labelled "now" point
    expect(r.points).toHaveLength(1)
    expect(r.points[0].label).toBe(NOW_LABEL)
  })

  it("returns just the now point when there is no intraday history", () => {
    const nowMs = new Date("2026-06-15T08:00:00Z").getTime()
    const r = buildIntradaySeries({ intraday: [], nowUsd: 500, nowTry: 17000, nowMs })
    expect(r.points).toHaveLength(1)
    expect(r.points[0].valueUsd).toBe(500)
    expect(r.twrEnd).toBe(0)
  })
})

/**
 * 1D headline = Today's daily return (the Portfolio page's engine), never
 * `now − first hourly point`. Scenario: yesterday's (rebuilt) daily close is
 * $1,000; this morning's hourly points were captured BEFORE a withdrawal dated
 * last week was entered at 10:30, so they still carry the withdrawn $494.
 */
describe("1D headline and line come from Today", () => {
  const snaps = [snapshot("2026-12-07", [{ ticker: "BTC", value_usd: 1000 }])]
  const intraday = [
    snap("2026-12-08T06:00:00Z", 1494, 50796), // stale: before the backdated write
    snap("2026-12-08T07:00:00Z", 1496, 50864), // stale
    snap("2026-12-08T08:00:00Z", 1001, 34034), // after the write
  ]
  const writes: LedgerWrite[] = [
    { changedAt: "2026-12-08T07:30:00Z", txDates: [null, "2026-12-02T09:00:00+00:00"] },
  ]
  const nowMs = new Date("2026-12-08T09:00:00Z").getTime()
  const nowUsd = 998
  const nowTry = 33932
  const todayFigure = () => {
    const r = computePortfolioDailyReturn(
      buildDailyReturnLookups(snaps, [], [], "2026-12-08"),
      bn(nowUsd),
    )!
    return {
      usd: r.dailyReturnUsd.toNumber(),
      pct: r.dailyReturnPct?.toNumber() ?? null,
      denomUsd: r.denomUsd.toNumber(),
    }
  }

  it("headline equals Today and the line ends on it, even with a stale first point", () => {
    const today = todayFigure()
    expect(today.usd).toBeCloseTo(-2, 9)
    // No invalidation: the first point is stale ($1,494) — the old math said −$496.
    const r = buildIntradaySeries({ intraday, nowUsd, nowTry, nowMs, today })
    expect(r.deltaUsd).toBeCloseTo(today.usd, 9)
    expect(r.deltaPct).toBeCloseTo(today.pct!, 9)
    expect(r.twrEnd).toBeCloseTo(today.pct!, 9)
    const last = r.points[r.points.length - 1]
    expect(last.changeUsd).toBeCloseTo(r.deltaUsd, 9)
    expect(last.twrPct).toBeCloseTo(r.twrEnd, 9)
    expect(r.points[0].changeUsd).toBeCloseTo(0, 9)
    // TRY at today's rate.
    expect(r.deltaTry).toBeCloseTo(-2 * (nowTry / nowUsd), 6)
  })

  it("drops hourly points captured before a backdated write", () => {
    const kept = dropStaleIntraday(intraday, writes, "2026-12-08")
    expect(kept.map((s) => s.captured_at)).toEqual(["2026-12-08T08:00:00Z"])
    const today = todayFigure()
    const r = buildIntradaySeries({ intraday: kept, nowUsd, nowTry, nowMs, today })
    expect(r.points).toHaveLength(2)
    expect(r.points[1].changeUsd).toBeCloseTo(today.usd, 9)
  })

  it("keeps every point when the write only touched today's transactions", () => {
    const todayOnly: LedgerWrite[] = [
      { changedAt: "2026-12-08T07:30:00Z", txDates: ["2026-12-08T07:29:00Z", null] },
    ]
    expect(dropStaleIntraday(intraday, todayOnly, "2026-12-08")).toHaveLength(3)
  })

  it("still draws 0 → headline when every point was invalidated", () => {
    const today = todayFigure()
    const r = buildIntradaySeries({ intraday: [], nowUsd, nowTry, nowMs, today })
    expect(r.points).toHaveLength(2)
    expect(r.points[0].changeUsd).toBeCloseTo(0, 9)
    expect(r.points[0].valueUsd).toBeCloseTo(nowUsd - today.usd, 9)
    expect(r.points[1].changeUsd).toBeCloseTo(today.usd, 9)
  })
})
