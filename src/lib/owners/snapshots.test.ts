import { describe, it, expect, vi } from "vitest"
import {
  valueHoldings,
  type HoldingRow,
} from "../../../supabase/functions/_shared/valuation.ts"
import {
  assetGroupingByTicker,
  deriveOwnerIntraday,
  deriveOwnerSnapshot,
  deriveOwnerSnapshots,
} from "@/lib/owners"
import type { IntradaySnapshot, Snapshot, SnapshotBreakdown } from "@/types/database"

vi.mock("@/lib/supabase", () => ({ supabase: {} }))
const { buildSnapshotInsert } = await import("@/lib/queries/snapshots")

// Generic fixture: two owners' platforms plus one unassigned platform.
const PLATFORMS = {
  xA: { name: "Exchange X A", color: "#111111" },
  xB: { name: "Exchange X B", color: "#222222" },
  bank: { name: "Bank Y", color: "#333333" },
}
const A_NAMES = new Set(["Exchange X A"])
const B_NAMES = new Set(["Exchange X B"])
const ALL_NAMES = new Set(Object.values(PLATFORMS).map((p) => p.name))

const CATALOG = [
  { ticker: "BTC", name: "Bitcoin", category: "crypto", tags: ["risk"] },
  { ticker: "VOO", name: "S&P ETF", category: "stock", tags: ["risk", "us"] },
  { ticker: "USD", name: "Dollar", category: "fiat", tags: [] },
]
const byTicker = assetGroupingByTicker(CATALOG)

function row(
  ticker: string,
  platform: keyof typeof PLATFORMS,
  balance: number,
): HoldingRow {
  const a = CATALOG.find((c) => c.ticker === ticker)!
  return {
    user_id: "u",
    balance,
    assets: { ...a, price_id: null, is_active: true },
    platforms: PLATFORMS[platform],
  }
}

const HOLDINGS = [
  row("BTC", "xA", 0.5),
  row("VOO", "xA", 3),
  row("BTC", "xB", 0.25),
  row("USD", "xB", 400),
  row("VOO", "bank", 2),
]
const PRICE_USD: Record<string, number> = { BTC: 60000, VOO: 500, USD: 1 }
const USD_TRY = 40
const NOW = Date.parse("2026-06-01T12:00:00Z")

/** The stored daily row exactly as the cron writes it. */
function cronSnapshot(): Snapshot {
  const prices = Object.fromEntries(
    Object.entries(PRICE_USD).map(([t, p]) => [
      t,
      { ticker: t, price_usd: p, price_try: p * USD_TRY, updated_at: new Date(NOW).toISOString() },
    ]),
  )
  const v = valueHoldings(HOLDINGS, prices, { usdTry: USD_TRY, eurTry: 45, goldGramTry: 3000 }, NOW)
  return {
    id: "s1",
    user_id: "u",
    snapshot_date: "2026-06-01",
    total_usd: v.totalUsd,
    total_try: v.totalTry,
    breakdown: {
      rates: { usd_try: USD_TRY, eur_try: 45, gold_gram_try: 3000 },
      by_category: v.byCategory,
      by_platform: v.byPlatform,
      by_tag: v.byTag,
      by_asset: v.byAsset,
    },
    created_at: "2026-06-01T20:55:00Z",
  }
}

function expectBreakdownClose(actual: SnapshotBreakdown, expected: SnapshotBreakdown) {
  for (const key of ["by_category", "by_tag", "by_platform"] as const) {
    expect(Object.keys(actual[key]).sort()).toEqual(Object.keys(expected[key]).sort())
    for (const [k, e] of Object.entries(expected[key])) {
      const a = actual[key][k]
      expect(a.usd).toBeCloseTo(e.usd, 6)
      expect(a.try).toBeCloseTo(e.try, 6)
      expect(a.pct).toBeCloseTo(e.pct, 9)
      if ("color" in e) expect((a as { color: string }).color).toBe(e.color)
    }
  }
  expect(actual.by_asset).toEqual(expected.by_asset)
  expect(actual.rates).toEqual(expected.rates)
}

describe("deriveOwnerSnapshot — shape matches the builders", () => {
  it("all platforms in scope reproduces the cron's stored row", () => {
    const stored = cronSnapshot()
    const d = deriveOwnerSnapshot(stored, ALL_NAMES, byTicker)!
    expect(d.total_usd).toBeCloseTo(stored.total_usd!, 6)
    expect(d.total_try).toBeCloseTo(stored.total_try!, 6)
    expectBreakdownClose(d.breakdown!, stored.breakdown!)
  })

  it("all platforms in scope reproduces the app's own builder", () => {
    const rows = HOLDINGS.map((h, i) => ({
      id: `h${i}`,
      user_id: "u",
      asset_id: h.assets!.ticker,
      platform_id: h.platforms!.name,
      balance: h.balance,
      created_at: "",
      updated_at: "",
      assets: { ...h.assets!, tags: h.assets!.tags ?? [] },
      platforms: h.platforms!,
    }))
    const prices = Object.fromEntries(
      Object.entries(PRICE_USD).map(([t, p]) => [
        t,
        { ticker: t, price_usd: p, price_try: p * USD_TRY, source: "t", updated_at: "" },
      ]),
    )
    const insert = buildSnapshotInsert("u", rows, prices, {
      date: "2026-06-01",
      source: "t",
      usd_try: USD_TRY,
      eur_try: 45,
      eur_usd: null,
      gold_gram_try: 3000,
    })
    const stored: Snapshot = {
      ...insert,
      id: "s",
      total_usd: Number(insert.total_usd),
      total_try: Number(insert.total_try),
      created_at: "",
    }
    const d = deriveOwnerSnapshot(stored, ALL_NAMES, byTicker)!
    expect(d.total_usd).toBeCloseTo(stored.total_usd!, 6)
    expectBreakdownClose(d.breakdown!, stored.breakdown!)
  })
})

describe("deriveOwnerSnapshot — one owner", () => {
  const stored = cronSnapshot()
  const a = deriveOwnerSnapshot(stored, A_NAMES, byTicker)!
  const b = deriveOwnerSnapshot(stored, B_NAMES, byTicker)!
  const rest = deriveOwnerSnapshot(stored, new Set(["Bank Y"]), byTicker)!

  it("re-sums totals from the owner's assets", () => {
    // A: 0.5 BTC × 60,000 + 3 VOO × 500
    expect(a.total_usd).toBe(31500)
    expect(a.total_try).toBe(31500 * USD_TRY)
    // B: 0.25 BTC × 60,000 + 400 USD
    expect(b.total_usd).toBe(15400)
  })

  it("owners + unassigned add up to the household row", () => {
    expect(a.total_usd! + b.total_usd! + rest.total_usd!).toBeCloseTo(stored.total_usd!, 6)
    expect(a.total_try! + b.total_try! + rest.total_try!).toBeCloseTo(stored.total_try!, 6)
  })

  it("rebuilds by_platform / by_category / by_tag with pct of the owner's total", () => {
    const bd = a.breakdown!
    expect(Object.keys(bd.by_platform)).toEqual(["Exchange X A"])
    expect(bd.by_platform["Exchange X A"]).toEqual({
      usd: 31500,
      try: 31500 * USD_TRY,
      color: "#111111",
      pct: 100,
    })
    expect(bd.by_category.crypto.usd).toBe(30000)
    expect(bd.by_category.crypto.pct).toBeCloseTo((30000 / 31500) * 100, 9)
    expect(bd.by_category.stock.usd).toBe(1500)
    expect(bd.by_category.fiat).toBeUndefined()
    // Tags overlap: VOO counts under both.
    expect(bd.by_tag.risk.usd).toBe(31500)
    expect(bd.by_tag.us.usd).toBe(1500)
    expect(bd.by_asset.every((e) => e.platform === "Exchange X A")).toBe(true)
  })

  it("keeps the stored row untouched", () => {
    expect(stored.breakdown!.by_asset).toHaveLength(5)
  })

  it("an owner with nothing on the day gets a zero row, not a gap", () => {
    const none = deriveOwnerSnapshot(stored, new Set(["Nowhere"]), byTicker)!
    expect(none.total_usd).toBe(0)
    expect(none.breakdown!.by_asset).toEqual([])
    expect(none.breakdown!.by_platform).toEqual({})
  })

  it("a ticker missing from the catalog counts in totals but in no category or tag", () => {
    const partial = assetGroupingByTicker(CATALOG.filter((c) => c.ticker !== "VOO"))
    const d = deriveOwnerSnapshot(stored, A_NAMES, partial)!
    expect(d.total_usd).toBe(31500)
    expect(d.breakdown!.by_platform["Exchange X A"].usd).toBe(31500)
    expect(d.breakdown!.by_category.stock).toBeUndefined()
    expect(d.breakdown!.by_category.crypto.pct).toBeCloseTo((30000 / 31500) * 100, 9)
  })

  it("a row without a breakdown cannot be derived and is dropped from a series", () => {
    const bare: Snapshot = { ...stored, id: "s0", breakdown: null }
    expect(deriveOwnerSnapshot(bare, A_NAMES, byTicker)).toBeNull()
    expect(deriveOwnerSnapshots([bare, stored], A_NAMES, byTicker).map((s) => s.id)).toEqual(["s1"])
  })
})

describe("deriveOwnerIntraday", () => {
  const point = (id: string, by_platform?: IntradaySnapshot["by_platform"]): IntradaySnapshot => ({
    id,
    user_id: "u",
    captured_at: `2026-06-01T${id}:00:00Z`,
    total_usd: 100,
    total_try: 4000,
    ...(by_platform === undefined ? {} : { by_platform }),
  })

  it("sums the owner's platforms and drops rows without per-platform totals", () => {
    const rows = [
      point("10"), // written before the column existed
      point("11", null),
      point("12", {
        "Exchange X A": { usd: 60, try: 2400 },
        "Exchange X B": { usd: 30, try: 1200 },
        "Bank Y": { usd: 10, try: 400 },
      }),
    ]
    const a = deriveOwnerIntraday(rows, A_NAMES)
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ id: "12", total_usd: 60, total_try: 2400 })
    expect(a[0].by_platform).toEqual({ "Exchange X A": { usd: 60, try: 2400 } })
    expect(deriveOwnerIntraday(rows, B_NAMES)[0].total_usd).toBe(30)
  })
})
