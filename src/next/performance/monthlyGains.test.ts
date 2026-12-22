import { describe, expect, it } from "vitest"
import { computePnLTimeSeries, computeTWRSeries } from "@/lib/performance"
import type { Snapshot, Transaction } from "@/types/database"
import { monthlyGains } from "./monthlyGains"

const snap = (snapshot_date: string, total_usd: number) =>
  ({ snapshot_date, total_usd }) as Snapshot
const deposit = (date: string, total_cost: number) =>
  ({
    id: date, type: "transfer_in", date: `${date}T10:00:00Z`, amount: total_cost,
    unit_price: 1, total_cost, price_currency: "USD", fee: null, linked_tx_id: null,
  }) as unknown as Transaction

const LIVE = { date: "2026-09-01", valueUsd: 2300, pnlUsd: 300 }
const run = (snapshots: Snapshot[], transactions: Transaction[], live = LIVE) =>
  monthlyGains({ snapshots, transactions, rates: [], live })
const sum = (rows: { gainUsd: number | null }[]) =>
  rows.reduce((s, r) => s + (r.gainUsd ?? 0), 0)

describe("monthlyGains", () => {
  const txs = [deposit("2025-01-10", 1000), deposit("2026-08-10", 1000)]
  const snaps = [
    snap("2025-08-31", 1040), snap("2025-12-31", 1100), snap("2026-06-30", 1200),
    snap("2026-07-31", 1150), snap("2026-08-09", 1160), snap("2026-08-10", 2160),
    snap("2026-08-31", 2280),
  ]

  it("covers the last 12 months, the current one last", () => {
    const rows = run(snaps, txs)
    expect(rows).toHaveLength(12)
    expect(rows[0].month).toBe("2025-10")
    expect(rows[11].month).toBe("2026-09")
  })

  it("leaves a deposit out of the money and the percent", () => {
    const august = run(snaps, txs).find((r) => r.month === "2026-08")!
    // 2280 − 1150 − 1000 deposited
    expect(august.gainUsd).toBeCloseTo(130, 6)
    expect(august.returnPct).toBeCloseTo((1160 / 1150) * (2280 / 2160) * 100 - 100, 2)
  })

  it("adds up to the P&L change over the same span", () => {
    const opening = computePnLTimeSeries(snaps, txs, []).find((p) => p.date === "2025-08-31")!
    expect(sum(run(snaps, txs))).toBeCloseTo(LIVE.pnlUsd - opening.pnlUsd, 6)
  })

  it("chains to the TWR over the same span", () => {
    const chained = run(snaps, txs).reduce((f, r) => f * (1 + (r.returnPct ?? 0) / 100), 1)
    const twr = computeTWRSeries([...snaps, snap(LIVE.date, LIVE.valueUsd)], txs, [])
    expect((chained - 1) * 100).toBeCloseTo(twr.endPct, 6)
  })

  it("has no figure for a month without a valuation; the next one carries it", () => {
    const rows = run(snaps, txs)
    expect(rows.find((r) => r.month === "2025-11")!.gainUsd).toBeNull()
    expect(rows.find((r) => r.month === "2025-12")!.gainUsd).toBeCloseTo(60, 6)
  })

  it("measures the first month from the first valuation, never from nothing", () => {
    const rows = run([snap("2026-07-15", 1100), snap("2026-07-31", 1150)], [txs[0]], {
      date: "2026-09-01", valueUsd: 1200, pnlUsd: 200,
    })
    expect(rows.find((r) => r.month === "2026-06")!.gainUsd).toBeNull()
    expect(rows.find((r) => r.month === "2026-07")!.gainUsd).toBeCloseTo(50, 6)
    expect(sum(rows)).toBeCloseTo(100, 6)
  })

  it("adds up to Total P&L when the portfolio began inside the span", () => {
    const rows = run([snap("2026-07-15", 1020), snap("2026-07-31", 1050)],
      [deposit("2026-07-10", 1000)], { date: "2026-09-01", valueUsd: 1090, pnlUsd: 90 })
    expect(rows.find((r) => r.month === "2026-07")!.gainUsd).toBeCloseTo(50, 6)
    expect(sum(rows)).toBeCloseTo(90, 6)
  })

  it("has only the live point: nothing to compare", () => {
    expect(run([], [txs[0]]).every((r) => r.gainUsd === null && r.returnPct === null)).toBe(true)
  })
})
