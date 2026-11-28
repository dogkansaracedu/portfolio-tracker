import { describe, it, expect } from "vitest"
import { computePortfolioPnL } from "@/lib/pnl/portfolio"
import {
  buildDailyReturnLookups,
  buildEnrichedAssets,
  buildSnapshotLookups,
  groupAssets,
} from "@/lib/portfolio/grouping"
import {
  holding,
  interestCash,
  prices,
  rate,
  transferIn,
} from "@/lib/pnl/test-fixtures"
import type { Asset } from "@/types/database"

/**
 * The Portfolio view model shows gain over paid cost (GLOSSARY.md#gain) on
 * rows, platform-scoped rows and group subtotals — docs/pnl-test-cases.md
 * Cases 31–36 at the row level. Case 32's TRY cash, split across two
 * platforms: interest landed on platform A only.
 */
const TRY_ASSET = {
  id: "try",
  ticker: "TRY",
  name: "Turkish lira",
  category: "fiat",
  price_id: null,
  icon_url: null,
  is_active: true,
  is_currency: true,
} as unknown as Asset

function setup() {
  const txs = [
    transferIn(100000, 1, {
      asset_id: "try",
      platform_id: "a",
      price_currency: "TRY",
      date: "2026-01-01",
    }),
    interestCash(10000, {
      asset_id: "try",
      platform_id: "a",
      price_currency: "TRY",
      date: "2026-06-01",
    }),
    transferIn(50000, 1, {
      asset_id: "try",
      platform_id: "b",
      price_currency: "TRY",
      date: "2026-01-01",
    }),
  ]
  const hA = holding({ balance: 110000, ticker: "TRY", isCurrency: true, assetId: "try", platformId: "a" })
  hA.platforms = { name: "A", color: "#111111" }
  const hB = holding({ balance: 50000, ticker: "TRY", isCurrency: true, assetId: "try", platformId: "b" })
  hB.id = "holding-try-b"
  hB.platforms = { name: "B", color: "#222222" }
  const holdings = [hA, hB]
  const priceMap = prices({ TRY: 1 / 50 })
  const rates = [rate("2026-01-01", { usd_try: 40 }), rate("2026-06-01", { usd_try: 45 })]
  const pnl = computePortfolioPnL({ holdings, prices: priceMap, transactions: txs, rates, snapshots: [] })
  const snapshotLookups = buildSnapshotLookups([], 50)
  const dailyReturnLookups = buildDailyReturnLookups([], txs, rates, "2026-11-29")
  const enriched = buildEnrichedAssets([TRY_ASSET], {
    holdings,
    prices: priceMap,
    assetPnLs: pnl.assetPnLs,
    totalCurrentValueUsd: pnl.totalCurrentValueUsd,
    snapshotLookups,
    dailyReturnLookups,
  })
  const ctx = { snapshotLookups, dailyReturnLookups, totalCurrentValueUsd: pnl.totalCurrentValueUsd }
  return { pnl, enriched, ctx }
}

describe("Portfolio rows show gain over paid cost", () => {
  it("asset row: held income counts as gain; paid cost per unit in ₺", () => {
    const { enriched } = setup()
    const row = enriched[0]
    // Value 160,000 × 0.02 = 3,200. Cost basis 2,500 + 222.22 + 1,250.
    // Paid cost 3,750 → gain −550 → −14.67%.
    expect(row.currentValueUsd).toBeCloseTo(3200, 6)
    expect(row.costBasisUsd).toBeCloseTo(3972.22, 2)
    expect(row.paidCostUsd).toBeCloseTo(3750, 6)
    expect(row.gainUsd).toBeCloseTo(-550, 6)
    expect(row.returnOnPaidCostPct!).toBeCloseTo((-550 / 3750) * 100, 6)
    expect(row.paidCostNative).toBeCloseTo(150000, 6) // ₺ balance − ₺ interest held
  })

  it("platform rows: each platform's own held income; group = Σ rows", () => {
    const { enriched, ctx, pnl } = setup()
    const groups = groupAssets("platform", enriched, pnl.holdingPnLs, ctx)
    const a = groups.find((g) => g.key === "a")!
    const b = groups.find((g) => g.key === "b")!
    expect(a.assets[0].gainUsd).toBeCloseTo(-300, 6) // Case 32
    expect(a.assets[0].returnOnPaidCostPct!).toBeCloseTo(-12, 6)
    expect(a.assets[0].paidCostNative).toBeCloseTo(100000, 6)
    expect(b.assets[0].gainUsd).toBeCloseTo(-250, 6) // no interest: pure FX
    expect(b.assets[0].paidCostNative).toBeCloseTo(50000, 6)
    expect(a.totalGainUsd).toBeCloseTo(-300, 6)
    expect(b.totalGainUsd).toBeCloseTo(-250, 6)

    const [cat] = groupAssets("category", enriched, pnl.holdingPnLs, ctx)
    expect(cat.totalGainUsd).toBeCloseTo(-550, 6)
  })
})
