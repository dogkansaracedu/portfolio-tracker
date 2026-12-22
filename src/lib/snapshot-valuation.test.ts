import { describe, expect, it } from "vitest"
import {
  valueHoldings,
  type HoldingRow,
} from "../../supabase/functions/_shared/valuation.ts"
import { STALE_PRICE_MS } from "../../supabase/functions/_shared/constants.ts"

const NOW = Date.parse("2026-06-01T20:55:00Z")
const RATES = { usdTry: 40, eurTry: 45, goldGramTry: 3000 }

function holding(ticker: string, price_source: string): HoldingRow {
  return {
    user_id: "u",
    balance: 2,
    assets: {
      ticker,
      price_id: null,
      name: ticker,
      category: "other",
      tags: [],
      is_active: true,
      price_source,
    },
    platforms: { name: "Bank Y", color: "#333333" },
  }
}

function value(ticker: string, price_source: string, ageMs: number) {
  const updated_at = new Date(NOW - ageMs).toISOString()
  return valueHoldings(
    [holding(ticker, price_source)],
    { [ticker]: { ticker, price_usd: 10, price_try: 400, updated_at } },
    RATES,
    NOW,
  )
}

describe("valueHoldings staleness", () => {
  it("treats a fetched price older than the limit as unpriced", () => {
    const v = value("AAA", "yahoo", STALE_PRICE_MS + 1)
    expect(v.unpriced.map((a) => [a.ticker, a.stale])).toEqual([["AAA", true]])
  })

  it("keeps a price at the limit", () => {
    const v = value("AAA", "yahoo", STALE_PRICE_MS)
    expect(v.unpriced).toEqual([])
    expect(v.totalUsd).toBe(20)
  })

  it("values cash refreshed by the hourly rate step", () => {
    expect(value("TRY", "tcmb", 60 * 60 * 1000).unpriced).toEqual([])
  })

  it("never treats a manual price as stale", () => {
    const v = value("AAA", "manual", 30 * STALE_PRICE_MS)
    expect(v.unpriced).toEqual([])
    expect(v.totalUsd).toBe(20)
  })
})
