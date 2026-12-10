import { describe, it, expect } from "vitest"
import { portfolioSummary, listHoldings, type PortfolioData } from "./portfolioSummary"
import { computePortfolioPnL } from "@/lib/pnl/portfolio"
import { holding, buy, transferIn, prices, snapshot, rate } from "@/lib/pnl/test-fixtures"
import { connectorScope, resolveOwnerArg } from "./ownerScope"
import type { Asset, Owner, Platform } from "@/types/database"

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

describe("owner views", () => {
  const owner = (id: string, short: string) =>
    ({ id, name: `Owner ${short}`, short_label: short, sort_order: 0 }) as unknown as Owner
  const owners = [owner("oa", "A"), owner("ob", "B")]
  const platforms = [
    { id: "pa", name: "Exchange X A", owner_id: "oa", display_name: "Exchange X" },
    { id: "pb", name: "Exchange X B", owner_id: "ob", display_name: "Exchange X" },
  ] as unknown as Platform[]

  // A holds 10 bought at 10 on its platform; B holds 5 deposited at 20.
  const data = book({
    holdings: [holding({ balance: 10, platformId: "pa" }), holding({ balance: 5, platformId: "pb" })],
    transactions: [
      buy(10, 10, { date: "2026-01-05", platform_id: "pa" }),
      transferIn(5, 20, { date: "2026-03-10", platform_id: "pb" }),
    ],
    snapshots: [
      snapshot("2026-03-01", [{ ticker: "ASSET", platform: "Exchange X A", value_usd: 100, price_usd: 10 }]),
      snapshot("2026-04-01", [
        { ticker: "ASSET", platform: "Exchange X A", value_usd: 200, price_usd: 20 },
        { ticker: "ASSET", platform: "Exchange X B", value_usd: 100, price_usd: 20 },
      ]),
    ],
  })
  const scopeOf = (arg?: string) => {
    const r = resolveOwnerArg(arg, owners)
    if (r.error !== null) throw new Error(r.error)
    return connectorScope(platforms, owners, r.view)
  }

  it("omitted / 'Hane' is the household, figures unchanged", () => {
    for (const arg of [undefined, "", "hane", "Hane"]) {
      const s = scopeOf(arg)
      expect(s.viewName).toBe("Hane")
      expect(s.scopeData(data)).toBe(data)
    }
  })

  it("owners by name or short label, case-insensitive; unknown is an error, never the household", () => {
    expect(scopeOf("owner a").viewName).toBe("Owner A")
    expect(scopeOf("b").viewName).toBe("Owner B")
    const r = resolveOwnerArg("Nobody", owners)
    expect(r.view).toBeNull()
    expect(r.error).toContain("Owner A (A)")
  })

  it("owner figures add up to the household's", () => {
    const hane = portfolioSummary(scopeOf().scopeData(data))
    const a = portfolioSummary(scopeOf("A").scopeData(data))
    const b = portfolioSummary(scopeOf("B").scopeData(data))
    expect(a.total_value_usd + b.total_value_usd).toBe(hane.total_value_usd)
    expect(a.net_invested_usd + b.net_invested_usd).toBe(hane.net_invested_usd)
    expect(a.total_value_usd).toBe(200)
    expect(b.net_invested_usd).toBe(100)
    // Allocation comes from the owner's own slice of the latest snapshot.
    expect(b.allocation.reduce((sum, g) => sum + g.value_usd, 0)).toBe(100)
  })

  it("labels: household marks the owner, an owner view shows the plain name", () => {
    const hane = scopeOf()
    expect(listHoldings(hane.scopeData(data), { label: hane.label }).map((h) => h.platform).sort()).toEqual([
      "Exchange X · A",
      "Exchange X · B",
    ])
    const a = scopeOf("A")
    expect(listHoldings(a.scopeData(data), { label: a.label }).map((h) => h.platform)).toEqual(["Exchange X"])
  })

  it("every label a view prints resolves back to its platform in that view", () => {
    for (const arg of [undefined, "A", "B"]) {
      const s = scopeOf(arg)
      for (const p of s.platforms) expect(s.resolvePlatform(s.label(p.id)!)).toEqual({ id: p.id })
    }
    expect(scopeOf().resolvePlatform("Exchange X").id).toBeNull()
  })

  it("filters holdings to one platform", () => {
    const rows = listHoldings(data, { platformId: "pb" })
    expect(rows).toHaveLength(1)
    expect(rows[0].quantity).toBe("5")
  })
})
