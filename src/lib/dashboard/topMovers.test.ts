import { describe, it, expect } from "vitest"
import { deriveTopMovers } from "@/lib/dashboard/topMovers"
import { computePortfolioPnL } from "@/lib/pnl/portfolio"
import { buy, sell, holding, prices, snapshot } from "@/lib/pnl/test-fixtures"
import type { Asset } from "@/types/database"

const NVDA = {
  id: "nvda",
  ticker: "NVDA",
  name: "NVIDIA",
  category: "stock_us",
  icon_url: null,
} as unknown as Asset

describe("deriveTopMovers", () => {
  // Regression (2026-12-08): one asset on two platforms. Transactions arrive
  // ordered by (asset, platform, date), so the newer platform's buy came first
  // and a single FIFO run over the mixed list let the older platform's 2025
  // sells eat it — paid cost $3,296.40 instead of the per-platform $3,077.20.
  it("matches the engine's per-(asset, platform) paid cost across platforms", () => {
    const m = { asset_id: "nvda", platform_id: "midas" }
    const o = { asset_id: "nvda", platform_id: "okx" }
    const transactions = [
      // Platform "okx" sorts first, as the fetch returns it.
      buy(4.996, 131.5653, { ...o, date: "2026-12-08" }),
      buy(5, 114.3, { ...m, date: "2025-02-03", fee: 1.5 }),
      sell(5, 110.37, { ...m, date: "2025-03-10", fee: 1.5 }),
      buy(5, 103.48, { ...m, date: "2025-04-16", fee: 1.5 }),
      sell(3, 173.9, { ...m, date: "2025-08-01", fee: 1.5 }),
      buy(3, 179.89, { ...m, date: "2025-08-25", fee: 1.5 }),
      buy(3, 170.88, { ...m, date: "2025-09-03", fee: 1.5 }),
      sell(2, 189.3, { ...m, date: "2025-10-13", fee: 1.5 }),
      sell(6, 180.55, { ...m, date: "2025-10-21", fee: 1.5 }),
      buy(15, 2416.9 / 15, { ...m, date: "2026-11-12", fee: 3 }),
    ]
    const holdings = [
      holding({ balance: 15, ticker: "NVDA", category: "stock_us", assetId: "nvda", platformId: "midas" }),
      holding({ balance: 4.996, ticker: "NVDA", category: "stock_us", assetId: "nvda", platformId: "okx" }),
    ]
    const { assetPnLs } = computePortfolioPnL({
      holdings,
      prices: prices({ NVDA: 130.26 }),
      transactions,
      rates: [],
      snapshots: [],
    })
    const snap = snapshot("2026-12-08", [
      { ticker: "NVDA", platform: "Midas", value_usd: 1953.915 },
      { ticker: "NVDA", platform: "OKX D", value_usd: 650.783956 },
    ])

    const [mover] = deriveTopMovers(snap.breakdown!.by_asset, [NVDA], assetPnLs)

    // Paid cost 2,419.90 + 657.30 = 3,077.20 against snapshot value 2,604.70.
    expect(mover.currentValueUsd).toBeCloseTo(2604.7, 2)
    expect(mover.gainUsd).toBeCloseTo(2604.698956 - 3077.2, 2)
    expect(mover.returnOnPaidCostPct!).toBeCloseTo(
      ((2604.698956 - 3077.2) / 3077.2) * 100,
      4,
    )
  })

  it("skips an asset the engine holds no position in", () => {
    const snap = snapshot("2026-12-08", [{ ticker: "NVDA", value_usd: 100 }])
    expect(deriveTopMovers(snap.breakdown!.by_asset, [NVDA], [])).toEqual([])
  })
})
