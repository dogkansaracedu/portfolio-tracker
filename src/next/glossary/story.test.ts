import { describe, expect, it } from "vitest"
import { bn } from "@/lib/config"
import { deannualizeLog1p, solveXirrLog1p, yearsBetween } from "@/lib/xirr"
import { EARLY, FUND_PCT, LATE, moneyWeightedPct, valueAt } from "./story"

describe("glossary story", () => {
  it("has one fund return and opposite results for the same money", () => {
    expect(FUND_PCT).toBeCloseTo(20, 9)
    expect(valueAt(EARLY, 2, 1) - 1100).toBeCloseTo(180, 9)
    expect(valueAt(LATE, 2, 1) - 1100).toBeCloseTo(-180, 9)
  })
  it.each([["early", EARLY], ["late", LATE]] as const)("%s: MWR is the app's XIRR", (_, deposits) => {
    // 2025 and 2026 have 365 days each: two equal periods.
    const flows = [
      { date: "2025-01-01", amountUsd: bn(deposits[0]) },
      { date: "2026-01-01", amountUsd: bn(deposits[1]) },
    ]
    const rate = solveXirrLog1p(flows, bn(valueAt(deposits, 2, 1)), "2027-01-01")
    const years = yearsBetween("2025-01-01", "2027-01-01")
    expect(moneyWeightedPct(deposits)).toBeCloseTo(
      deannualizeLog1p(rate!, years).times(100).toNumber(), 6,
    )
  })
})
