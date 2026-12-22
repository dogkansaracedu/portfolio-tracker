import { describe, expect, it } from "vitest"
import { unitPrice } from "@/next/asset/unitPrice"

const asset = (ticker: string, category: string) =>
  ({ ticker, category, is_currency: category === "fiat" })
const prices = { currentPriceUsd: 2.5, currentPriceTry: 100 }

describe("unitPrice", () => {
  it("is in the currency the asset is priced in", () => {
    expect(unitPrice(asset("AAPL", "stock_us"), prices)).toBe("$2.50")
    expect(unitPrice(asset("TI1", "fund"), prices)).toBe("₺100,00")
    expect(unitPrice(asset("EUR", "fiat"), prices)).toBe("$2.50")
  })

  it("is absent without a price", () => {
    expect(unitPrice(asset("AAPL", "stock_us"), { currentPriceUsd: 0, currentPriceTry: 0 })).toBeNull()
  })
})
