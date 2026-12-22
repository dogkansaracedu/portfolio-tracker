import { describe, expect, it } from "vitest"
import type { AssetHistoryPoint } from "@/lib/portfolio/assetHistory"
import { buildAssetChart, paidCostUsd } from "./assetChart"

const point = (date: string, over: Partial<AssetHistoryPoint> = {}): AssetHistoryPoint => ({
  date, valueUsd: 120, valueTry: 4800, priceUsd: 12, amount: 10, usdTry: 40,
  costBasisUsd: 100, heldIncomeUsd: 0, ...over,
})
const trade = (type: "buy" | "sell" | "transfer_in", day: string) =>
  ({ type, date: `${day}T09:00:00Z` })

describe("buildAssetChart", () => {
  it("reads value and paid cost in the display currency, at the day's own rate", () => {
    const history = [point("2026-08-01"), point("2026-08-02", { heldIncomeUsd: 10, usdTry: 50 })]
    expect(paidCostUsd(history[1])).toBe(90)
    expect(buildAssetChart(history, [], "USD")).toMatchObject({ values: [120, 120], cost: [100, 90] })
    expect(buildAssetChart(history, [], "TRY")).toMatchObject({ values: [4800, 4800], cost: [4000, 4500] })
  })

  it("breaks the line where nothing was held", () => {
    const chart = buildAssetChart(
      [point("2026-06-01"), point("2026-08-01", { flatBefore: true })], [], "USD")
    expect(chart.values).toEqual([120, null, 120])
    expect(chart.cost).toEqual([100, 0, 100])
    expect(chart.times[0]).toBeLessThan(chart.times[1])
    expect(chart.times[1]).toBeLessThan(chart.times[2])
  })

  it("marks buys and sells on the first valuation that includes them", () => {
    const history = [point("2026-08-01"), point("2026-08-08"), point("2026-08-15")]
    const chart = buildAssetChart(history, [
      trade("buy", "2026-07-01"), trade("buy", "2026-08-01"),
      trade("sell", "2026-08-03"), trade("transfer_in", "2026-08-15"),
    ], "USD")
    expect(chart.dots).toEqual([0, 1])
  })

  it("marks the closing sell on the last day held, the return on its own day", () => {
    const chart = buildAssetChart(
      [point("2026-06-01"), point("2026-06-02"), point("2026-08-01", { flatBefore: true }), point("2026-08-02")],
      [trade("sell", "2026-06-03"), trade("buy", "2026-08-01"), trade("sell", "2026-08-20")], "USD")
    expect(chart.dots).toEqual([1, 3, 4])
  })

  it("is empty without history", () => {
    expect(buildAssetChart([], [trade("buy", "2026-08-01")], "USD").times).toEqual([])
  })
})
