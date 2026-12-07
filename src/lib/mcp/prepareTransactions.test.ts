import { describe, it, expect } from "vitest"
import { prepareTransactions, type PrepareContext, type TransactionDraft } from "./prepareTransactions"
import type { Asset, Platform } from "@/types/database"

const asset = (id: string, ticker: string, category: string) =>
  ({ id, ticker, name: `${ticker} Name`, category }) as unknown as Asset

const AAPL = asset("a-aapl", "AAPL", "stock_us")
const THYAO = asset("a-thy", "THYAO", "stock_bist")
const BTC = asset("a-btc", "BTC", "crypto")
const IBKR = { id: "p-ibkr", name: "IBKR" } as unknown as Platform

const ctx = (over: Partial<PrepareContext> = {}): PrepareContext => ({
  assets: [AAPL, THYAO, BTC],
  platforms: [IBKR],
  balances: new Map(),
  existing: [],
  ...over,
})

const draft = (over: Partial<TransactionDraft> = {}): TransactionDraft => ({
  date: "2026-01-15",
  asset: "AAPL",
  platform: "IBKR",
  type: "buy",
  quantity: 2,
  unit_price: 150,
  ...over,
})

describe("prepareTransactions", () => {
  it("resolves names case-insensitively, defaults native currency, builds payload", () => {
    const [buy, bist, sell] = prepareTransactions(
      [
        draft({ asset: "aapl", platform: "ibkr" }),
        draft({ asset: "thyao", unit_price: 300 }),
        draft({ type: "sell", asset: "btc", unit_price: 100 }),
      ],
      ctx({ balances: new Map([["a-btc|p-ibkr", "5"]]) }),
    )
    expect(buy.errors).toEqual([])
    expect(buy.normalized.asset).toBe("AAPL")
    expect(buy.normalized.platform).toBe("IBKR")
    expect(buy.normalized.currency).toBe("USD")
    expect(buy.normalized.total).toBe("300")
    expect(buy.payload?.funding_platform_id).toBe("p-ibkr")
    expect(buy.payload?.date).toBe("2026-01-15T00:00:00Z")
    expect(bist.normalized.currency).toBe("TRY")
    expect(sell.normalized.currency).toBe("USD")
    expect(sell.payload?.funding_platform_id).toBeNull()
  })

  it.each([
    ["unknown asset", { asset: "NOPE" }],
    ["unknown platform", { platform: "Nowhere" }],
    ["unknown type", { type: "gift" }],
    ["future date", { date: "2999-01-01" }],
  ])("rejects %s with no payload", (_name, over) => {
    const [row] = prepareTransactions([draft(over)], ctx())
    expect(row.errors.length).toBeGreaterThan(0)
    expect(row.payload).toBeNull()
  })

  it("flags exactly one of two identical drafts when one is already recorded", () => {
    const rows = prepareTransactions(
      [draft({ quantity: 1.5 }), draft({ quantity: 1.5 })],
      ctx({
        existing: [
          {
            date: "2026-01-15",
            assetId: "a-aapl",
            type: "buy",
            amount: "1.50",
            unitPrice: "150",
            priceCurrency: "USD",
          },
        ],
      }),
    )
    expect(rows.filter((r) => r.likely_duplicate)).toHaveLength(1)
  })

  it("warns on a sell above the balance but not when a batch buy covers it", () => {
    const [over] = prepareTransactions(
      [draft({ type: "sell", quantity: 5 })],
      ctx({ balances: new Map([["a-aapl|p-ibkr", "2"]]) }),
    )
    expect(over.warnings.some((w) => w.includes("Exceeds"))).toBe(true)
    expect(over.payload).not.toBeNull()

    const [, covered] = prepareTransactions(
      [draft({ quantity: 5 }), draft({ type: "sell", quantity: 5, date: "2026-01-16" })],
      ctx(),
    )
    expect(covered.warnings).toEqual([])
  })
})
