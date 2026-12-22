import { describe, expect, it } from "vitest"
import { priceKey } from "@/lib/priceId"
import { prefillPrice } from "@/lib/transactions/prefillPrice"

const BTC = { ticker: "BTC", category: "crypto", price_id: "BTC-USD" }
const THYAO = { ticker: "THYAO", category: "stock_bist", price_id: "THYAO.IS" }

describe("priceKey", () => {
  it("uses price_id, else the ticker", () => {
    expect(priceKey(BTC)).toBe("BTC-USD")
    expect(priceKey({ ticker: "VOO", price_id: null })).toBe("VOO")
  })
})

describe("prefillPrice", () => {
  it("finds a price stored under price_id", () => {
    const prices = { "BTC-USD": { price_usd: 60000, price_try: 2_400_000 } }
    expect(prefillPrice(BTC, prices)).toEqual({ unitPrice: 60000, currency: "USD" })
  })

  it("prices a TRY-native asset in lira", () => {
    const prices = { "THYAO.IS": { price_usd: 7.5, price_try: 300 } }
    expect(prefillPrice(THYAO, prices)).toEqual({ unitPrice: 300, currency: "TRY" })
  })

  it("keeps the native currency when there is no usable price", () => {
    expect(prefillPrice(THYAO, {})).toEqual({ unitPrice: null, currency: "TRY" })
    expect(
      prefillPrice(THYAO, { "THYAO.IS": { price_usd: 7.5, price_try: null } }),
    ).toEqual({ unitPrice: null, currency: "TRY" })
  })
})
