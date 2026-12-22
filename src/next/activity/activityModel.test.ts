import { describe, expect, it } from "vitest"
import { dayLabel, groupByDay, isLinkedCashLeg, signedTotal } from "./activityModel"

describe("activity rows", () => {
  it("signs a total by where the cash goes", () => {
    expect(signedTotal({ type: "buy", total_cost: 100 })).toBe(-100)
    expect(signedTotal({ type: "sell", total_cost: 100 })).toBe(100)
    expect(signedTotal({ type: "transfer_in", total_cost: 100 })).toBe(100)
    expect(signedTotal({ type: "transfer_out", total_cost: 100 })).toBe(-100)
    expect(signedTotal({ type: "dividend", total_cost: 100 })).toBe(100)
    expect(signedTotal({ type: "tax", total_cost: 100 })).toBe(-100)
  })

  it("leaves out a trade's cash leg but keeps a transfer's other side", () => {
    expect(isLinkedCashLeg({ type: "cash_debit", linked_tx_id: "a" })).toBe(true)
    expect(isLinkedCashLeg({ type: "transfer_in", linked_tx_id: "a" })).toBe(false)
  })

  it("groups by home-timezone day in the given order", () => {
    const rows = ["2026-08-26T22:30:00Z", "2026-08-26T00:00:00Z", "2025-08-26T00:00:00Z"]
      .map((date) => ({ date }))
    expect(groupByDay(rows).map((g) => [g.day, g.rows.length])).toEqual([
      ["2026-08-27", 1],
      ["2026-08-26", 1],
      ["2025-08-26", 1],
    ])
  })

  it("names a day, with the year only outside this one", () => {
    expect(dayLabel("2026-09-01", "2026-09-01")).toBe("Today")
    expect(dayLabel("2026-08-26", "2026-09-01")).toBe("26 Aug")
    expect(dayLabel("2025-09-06", "2026-09-01")).toBe("6 Sep 2025")
  })
})
