import { describe, expect, it } from "vitest"
import type { EnrichedAsset } from "@/hooks/usePortfolio"
import type { Asset } from "@/types/database"
import { averageCost } from "@/next/asset/averageCost"

const asset = (ticker: string, category: string) =>
  ({ ticker, category, is_currency: category === "fiat" }) as Asset
const held = (totalBalance: number, paidCostUsd: number) =>
  ({ totalBalance, paidCostUsd, paidCostNative: null, nativeCurrency: "USD" }) as EnrichedAsset

describe("averageCost", () => {
  it("is the paid cost per unit", () => {
    expect(averageCost(asset("AAPL", "stock_us"), held(2, 300))).toBe("$150.00")
    expect(averageCost(asset("EUR", "fiat"), held(100, 108))).toBe("$1.08")
  })

  it("is absent for dollars, whatever interest did to their cost", () => {
    for (const [ticker, category] of [["USD", "fiat"], ["USDT", "crypto"], ["USDC", "crypto"]]) {
      expect(averageCost(asset(ticker, category), held(1000, 990))).toBeNull()
    }
  })
})
