import { describe, expect, it } from "vitest"
import { bn } from "@/lib/config"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import {
  balanceEffect,
  negativeHoldings,
  projectNegativeBalances,
} from "@/lib/negative-balance"

const h = (asset_id: string, platform_id: string, balance: number | string) => ({
  asset_id,
  platform_id,
  balance,
})

describe("balanceEffect", () => {
  it("adds for add types, subtracts for subtract types", () => {
    expect(balanceEffect(TRANSACTION_TYPES.BUY, 2).toFixed()).toBe("2")
    expect(balanceEffect(TRANSACTION_TYPES.CASH_CREDIT, "1.5").toFixed()).toBe("1.5")
    expect(balanceEffect(TRANSACTION_TYPES.CASH_DEBIT, 3).toFixed()).toBe("-3")
    expect(balanceEffect(TRANSACTION_TYPES.TAX, "0.1").toFixed()).toBe("-0.1")
  })
})

describe("projectNegativeBalances", () => {
  it("flags a cash leg against a holding the platform doesn't have", () => {
    // The OKX D case: a buy's cash_debit booked against USD with no USD there.
    const out = projectNegativeBalances(
      [h("btc", "okx", "0.1")],
      [
        { assetId: "btc", platformId: "okx", delta: balanceEffect(TRANSACTION_TYPES.BUY, "0.01") },
        { assetId: "usd", platformId: "okx", delta: balanceEffect(TRANSACTION_TYPES.CASH_DEBIT, "657.30") },
      ],
    )
    expect(out).toHaveLength(1)
    expect(out[0].assetId).toBe("usd")
    expect(out[0].balance.toFixed()).toBe("-657.3")
  })

  it("is silent when the balance covers the leg, including exactly to zero", () => {
    const out = projectNegativeBalances(
      [h("usd", "okx", "100")],
      [{ assetId: "usd", platformId: "okx", delta: bn(-100) }],
    )
    expect(out).toEqual([])
  })

  it("nets deltas on the same holding (an edit reverses its old legs)", () => {
    // Old debit 80 reversed, new debit 150, on a balance of 20 (= 100 − 80).
    const out = projectNegativeBalances(
      [h("usd", "okx", "20")],
      [
        { assetId: "usd", platformId: "okx", delta: bn(80) },
        { assetId: "usd", platformId: "okx", delta: bn(-150) },
      ],
    )
    expect(out).toHaveLength(1)
    expect(out[0].balance.toFixed()).toBe("-50")

    const fine = projectNegativeBalances(
      [h("usd", "okx", "20")],
      [
        { assetId: "usd", platformId: "okx", delta: bn(80) },
        { assetId: "usd", platformId: "okx", delta: bn(-90) },
      ],
    )
    expect(fine).toEqual([])
  })

  it("doesn't blame a save that tops up an already-negative holding", () => {
    const out = projectNegativeBalances(
      [h("usd", "okx", "-500")],
      [{ assetId: "usd", platformId: "okx", delta: bn(100) }],
    )
    expect(out).toEqual([])
  })

  it("keeps full precision", () => {
    const out = projectNegativeBalances(
      [h("eth", "p", "0.1")],
      [{ assetId: "eth", platformId: "p", delta: bn("-0.100000000000000001") }],
    )
    expect(out[0].balance.toFixed()).toBe("-0.000000000000000001")
  })
})

describe("negativeHoldings", () => {
  it("returns only balances below zero", () => {
    const rows = [h("a", "p", "1"), h("b", "p", "-657.3"), h("c", "p", 0)]
    expect(negativeHoldings(rows).map((r) => r.asset_id)).toEqual(["b"])
  })
})
