import { describe, it, expect } from "vitest"
import { portfolioSummary, listHoldings, type PortfolioData } from "./portfolioSummary"
import { computePortfolioPnL } from "@/lib/pnl/portfolio"
import { holding, buy, transferIn, prices, snapshot, rate } from "@/lib/pnl/test-fixtures"
import type { Asset } from "@/types/database"

const assets = [{ id: "asset", ticker: "ASSET", name: "ASSET", category: "crypto", is_currency: false }] as unknown as Asset[]

function book(extra: Partial<PortfolioData> = {}): PortfolioData {
  return {
    holdings: [holding({ balance: 15 })],
    prices: prices({ ASSET: 20 }),
    transactions: [
      buy(10, 10, { date: "2026-01-05" }),
      transferIn(5, 20, { date: "2026-03-10" }),
    ],
    rates: [rate("2026-01-01", { usd_try: 40 })],
    snapshots: [
      snapshot("2026-03-01", [{ ticker: "ASSET", value_usd: 100, price_usd: 20 }]),
      snapshot("2026-04-01", [{ ticker: "ASSET", value_usd: 300, price_usd: 20 }]),
    ],
    assets,
    ...extra,
  }
}

const r2 = (n: number) => Number(n.toFixed(2))

describe("portfolioSummary", () => {
  it("totals match the P&L engine; total P&L = value - net invested", () => {
    const data = book()
    const pnl = computePortfolioPnL({
      holdings: data.holdings,
      prices: data.prices,
      transactions: data.transactions,
      rates: data.rates,
      snapshots: data.snapshots,
      currencyAssetIds: new Set(),
    })
    const s = portfolioSummary(data)
    expect(s.total_value_usd).toBe(r2(pnl.totalCurrentValueUsd.toNumber()))
    expect(s.net_invested_usd).toBe(r2(pnl.totalInvestedUsd.toNumber()))
    expect(s.total_pnl_usd).toBe(r2(s.total_value_usd - s.net_invested_usd))
    expect(s.total_value_try).toBe(r2(s.total_value_usd * 40))
  })

  it("period P&L excludes a deposit made inside the period", () => {
    const s = portfolioSummary(book(), { from: "2026-03-02", to: "2026-04-01" })
    const p = s.period!
    expect(p.pnl_usd).toBe(r2((p.end_value_usd! - p.start_value_usd!) - p.net_deposits_usd!))
    expect(p.net_deposits_usd).toBe(100)
    expect(p.pnl_usd).toBe(100)
  })

  it("returns null pnl with a note when no snapshot precedes `from`", () => {
    const p = portfolioSummary(book(), { from: "2026-02-01", to: "2026-04-01" }).period!
    expect(p.pnl_usd).toBeNull()
    expect(p.note).toContain("2026-02-01")
  })
})

describe("listHoldings", () => {
  it("returns one row per holding sorted by value desc, quantity as string", () => {
    const data = book({
      holdings: [
        holding({ balance: 1, ticker: "SMALL", assetId: "s", platformId: "platform" }),
        holding({ balance: 15 }),
      ],
      prices: prices({ ASSET: 20, SMALL: 5 }),
      transactions: [
        buy(15, 10, { date: "2026-01-05" }),
        buy(1, 5, { date: "2026-01-05", asset_id: "s" }),
      ],
    })
    const rows = listHoldings(data)
    expect(rows).toHaveLength(2)
    expect(rows[0].asset).toBe("ASSET")
    expect(rows[0].value_usd).toBeGreaterThanOrEqual(rows[1].value_usd)
    expect(rows[0].quantity).toBe("15")
  })
})
