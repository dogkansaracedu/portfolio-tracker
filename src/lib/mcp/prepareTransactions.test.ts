import { describe, it, expect } from "vitest"
import { prepareTransactions, type PrepareContext, type TransactionDraft } from "./prepareTransactions"
import type { Asset, Platform } from "@/types/database"

const asset = (id: string, ticker: string, category: string) =>
  ({ id, ticker, name: `${ticker} Name`, category }) as unknown as Asset

const AAPL = asset("a-aapl", "AAPL", "stock_us")
const THYAO = asset("a-thy", "THYAO", "stock_bist")
const BTC = asset("a-btc", "BTC", "crypto")
const USDT = asset("a-usdt", "USDT", "crypto")
const DOGE = asset("a-doge", "DOGE", "crypto")
const IBKR = { id: "p-ibkr", name: "IBKR" } as unknown as Platform

const ctx = (over: Partial<PrepareContext> = {}): PrepareContext => ({
  assets: [AAPL, THYAO, BTC, USDT, DOGE],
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

  describe("funding", () => {
    it("defaults a buy to its platform's cash; 'cash' and the price currency mean the same", () => {
      const rows = prepareTransactions(
        [draft(), draft({ funding: "cash" }), draft({ funding: "usd" })],
        ctx(),
      )
      for (const r of rows) {
        expect(r.errors).toEqual([])
        expect(r.payload?.funding_platform_id).toBe("p-ibkr")
        expect(r.payload?.funding_asset_id).toBeUndefined()
        expect(r.normalized.funding).toBe("IBKR — USD")
      }
    })

    it("external: no cash debit", () => {
      const [row] = prepareTransactions([draft({ funding: "External" })], ctx())
      expect(row.errors).toEqual([])
      expect(row.payload?.funding_platform_id).toBeNull()
      expect(row.normalized.funding).toBe("External cash (no deduction)")
    })

    it("settlement stablecoin: debits that coin on the same platform", () => {
      const [row] = prepareTransactions([draft({ asset: "BTC", unit_price: 100, funding: "usdt" })], ctx())
      expect(row.errors).toEqual([])
      expect(row.payload?.funding_platform_id).toBe("p-ibkr")
      expect(row.payload?.funding_asset_id).toBe("a-usdt")
      expect(row.normalized.funding).toBe("IBKR — USDT")
    })

    it.each([
      ["a stablecoin on a non-USD buy", { asset: "THYAO", unit_price: 300, funding: "USDT" }, "USD-priced"],
      ["a coin that is not a settlement stablecoin", { asset: "BTC", funding: "DOGE" }, "not a funding source"],
      ["an unknown source", { funding: "Midas" }, "not a funding source"],
      ["another fiat currency", { funding: "TRY" }, "not a funding source"],
      ["funding on a sell", { type: "sell", funding: "cash" }, "only a buy"],
    ])("rejects %s", (_name, over, msg) => {
      const [row] = prepareTransactions([draft(over)], ctx())
      expect(row.errors.some((e) => e.startsWith("funding:") && e.includes(msg))).toBe(true)
      expect(row.payload).toBeNull()
    })

    it("leaves non-buys without a funding column", () => {
      const [row] = prepareTransactions([draft({ type: "dividend" })], ctx())
      expect(row.normalized.funding).toBeNull()
    })
  })
})
