import { describe, expect, it } from "vitest"
import { assetClass } from "./assetClass"

describe("assetClass", () => {
  it.each([
    ["stock_us", "AAPL", "stock"],
    ["stock_bist", "THYAO.IS", "stock"],
    ["fiat", "TRY", "cash"],
    ["fund", "AFT", "cash"],
    ["crypto", "USDT", "cash"],
    ["crypto", "usdc", "cash"],
    ["gold", "XAU_GRAM", "gold"],
    ["gold", "XAUT", "gold"],
    ["crypto", "PAXG", "gold"],
    ["crypto", "BTC", "crypto"],
    ["vehicle", "CAR", "other"],
  ] as const)("%s %s is %s", (category, ticker, expected) => {
    expect(assetClass({ category: category as never, ticker })).toBe(expected)
  })
})
