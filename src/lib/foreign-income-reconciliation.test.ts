import { describe, expect, it } from "vitest"
import {
  foreignIncomeByOwner,
  foreignIncomeReconciliationState,
} from "@/lib/foreign-income-reconciliation"
import { rate, tx } from "@/lib/pnl/test-fixtures"
import type { ForeignIncomeReconciliation, Owner } from "@/types/database"

function row(
  overrides: Partial<ForeignIncomeReconciliation> = {},
): ForeignIncomeReconciliation {
  return {
    id: "r1",
    user_id: "u1",
    tax_year: 2026,
    statement_amount_try: 6000,
    recorded_amount_try: 6000,
    recorded_fingerprint: "fingerprint-a",
    note: null,
    reconciled_at: "2026-09-12T12:00:00Z",
    created_at: "2026-09-12T12:00:00Z",
    ...overrides,
  }
}

describe("foreignIncomeReconciliationState", () => {
  it("reports an untouched year as not started", () => {
    expect(
      foreignIncomeReconciliationState(null, 6000, "fingerprint-a").status,
    ).toBe(
      "not-started",
    )
  })

  it("matches amounts within one kuruş", () => {
    expect(
      foreignIncomeReconciliationState(
        row({ statement_amount_try: 6000.004 }),
        6000,
        "fingerprint-a",
      ).status,
    ).toBe("matched")
  })

  it("preserves the signed verified-minus-recorded difference", () => {
    const state = foreignIncomeReconciliationState(
      row({ statement_amount_try: 6200 }),
      6000,
      "fingerprint-a",
    )
    expect(state.status).toBe("difference")
    expect(state.differenceTry.toFixed(2)).toBe("200.00")
  })

  it("becomes stale when the contributing transactions change", () => {
    const state = foreignIncomeReconciliationState(
      row(),
      6100,
      "fingerprint-b",
    )
    expect(state.status).toBe("stale")
    expect(state.differenceTry.toFixed(2)).toBe("-100.00")
  })

  it("becomes stale when rows change even if the total stays the same", () => {
    const state = foreignIncomeReconciliationState(
      row(),
      6000,
      "fingerprint-b",
    )
    expect(state.status).toBe("stale")
    expect(state.differenceTry.toFixed(2)).toBe("0.00")
  })
})

describe("foreignIncomeByOwner", () => {
  const owner = (id: string, name: string, sort_order: number): Owner => ({
    id,
    user_id: "u1",
    name,
    short_label: name.slice(-1),
    sort_order,
    created_at: "2026-01-01T00:00:00Z",
  })
  const owners = [owner("a", "Owner A", 0), owner("b", "Owner B", 1)]
  const platforms = [
    { id: "pa", name: "Broker X A", owner_id: "a" },
    { id: "pb", name: "Broker X B", owner_id: "b" },
    { id: "pz", name: "Broker Z", owner_id: null },
  ]
  const rates = [rate("2026-03-10", { usd_try: 40 })]
  const income = (platform_id: string, usd: number) =>
    tx({
      type: "dividend",
      asset_id: "us",
      platform_id,
      total_cost: usd,
      price_currency: "USD",
      date: "2026-03-10",
    })

  it("evaluates each owner on their own platforms, highest total first", () => {
    const result = foreignIncomeByOwner({
      owners,
      platforms,
      // A: $300 → ₺12,000 (under 22,000); B: $600 → ₺24,000 (over).
      // Together ₺36,000, but the threshold is per person.
      transactions: [income("pa", 300), income("pb", 600), income("pb", 0)],
      rates,
      year: 2026,
      declarableAssetIds: new Set(["us"]),
      threshold: 22000,
    })
    expect(result.map((r) => [r.owner.name, r.ytdTry, r.crossed])).toEqual([
      ["Owner B", 24000, true],
      ["Owner A", 12000, false],
    ])
    expect(result[1].pct).toBeCloseTo((12000 / 22000) * 100)
  })

  it("counts unassigned platforms for nobody and keeps crossed false without a threshold", () => {
    const result = foreignIncomeByOwner({
      owners,
      platforms,
      transactions: [income("pz", 1000)],
      rates,
      year: 2026,
      declarableAssetIds: new Set(["us"]),
      threshold: null,
    })
    expect(result.every((r) => r.ytdTry === 0 && !r.crossed && r.pct === null)).toBe(true)
  })
})
