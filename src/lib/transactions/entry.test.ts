import { describe, expect, it, vi } from "vitest"
import {
  buildEntry,
  canSettleInStablecoin,
  defaultFundingSource,
  exceedsBalance,
  fundingOptions,
  fundingShortfall,
  projectEntryNegatives,
  type EntryInput,
} from "@/lib/transactions/entry"

// `@/lib/supabase` throws on import when the env vars are absent (vitest).
vi.mock("@/lib/supabase", () => ({ supabase: {} }))

const USD = { id: "usd", category: "fiat", ticker: "USD" }
const TRY = { id: "try", category: "fiat", ticker: "TRY" }
const USDT = { id: "usdt", category: "crypto", ticker: "USDT" }
const BTC = { id: "btc", category: "crypto", ticker: "BTC" }
const VOO = { id: "voo", category: "stock_us", ticker: "VOO" }
const assets = [TRY, USD, USDT, BTC, VOO]
const holdings = [
  { asset_id: "usd", platform_id: "p1", balance: "1000" },
  { asset_id: "usdt", platform_id: "p1", balance: "50" },
  { asset_id: "voo", platform_id: "p1", balance: "5.5763" },
]

const buy: EntryInput = {
  type: "buy",
  assetId: "voo",
  platformId: "p1",
  date: new Date(2026, 0, 21),
  amount: "2",
  unitPrice: "500.1",
  priceCurrency: "USD",
  fee: "",
  feeCurrency: "USD",
  notes: "",
  fundingSource: null,
  proceedsAssetId: null,
}

describe("buildEntry", () => {
  it("writes the full row of an external buy", () => {
    expect(buildEntry(buy)).toEqual({
      payload: {
        asset_id: "voo",
        platform_id: "p1",
        type: "buy",
        date: "2026-01-21T00:00:00Z",
        amount: 2,
        unit_price: 500.1,
        price_currency: "USD",
        total_cost: 1000.2,
        fee: 0,
        fee_currency: null,
        related_asset_id: null,
        linked_tx_id: null,
        notes: null,
      },
      options: { fundingPlatformId: null, settlementAssetId: null },
    })
  })

  it("multiplies decimal strings without float error", () => {
    const { payload } = buildEntry({ ...buy, amount: "0.1", unitPrice: "0.2" })
    expect(payload.total_cost).toBe(0.02)
  })

  it("keeps the fee currency only when a fee was typed", () => {
    const { payload } = buildEntry({ ...buy, fee: "1.5", feeCurrency: "TRY" })
    expect([payload.fee, payload.fee_currency]).toEqual([1.5, "TRY"])
  })

  it("a buy settles on its funding source, a sell on its proceeds choice", () => {
    const fundingSource = { platformId: "p1", assetId: "usdt" }
    expect(buildEntry({ ...buy, fundingSource }).options).toEqual({
      fundingPlatformId: "p1",
      settlementAssetId: "usdt",
    })
    const sell = { ...buy, type: "sell" as const }
    expect(buildEntry(sell).options.settlementAssetId).toBeNull()
    expect(buildEntry({ ...sell, proceedsAssetId: "usdt" }).options.settlementAssetId).toBe("usdt")
  })

  it("records the paying asset on income only", () => {
    expect(buildEntry({ ...buy, relatedAssetId: "btc" }).payload.related_asset_id).toBeNull()
    expect(
      buildEntry({ ...buy, type: "dividend", relatedAssetId: "btc" }).payload.related_asset_id,
    ).toBe("btc")
  })
})

describe("funding", () => {
  const args = { ...buy, assets, holdings }
  it("defaults to the platform's cash only when it covers trade and fee", () => {
    const cash = { platformId: "p1", assetId: "usd" }
    expect(defaultFundingSource({ ...args, unitPrice: "499" })).toEqual(cash)
    expect(defaultFundingSource({ ...args, unitPrice: "500" })).toEqual(cash)
    expect(defaultFundingSource({ ...args, unitPrice: "500", fee: "1" })).toBeNull()
    expect(
      defaultFundingSource({ ...args, unitPrice: "500", fee: "1", feeCurrency: "TRY" }),
    ).toEqual(cash)
    expect(defaultFundingSource({ ...args, amount: "" })).toBeNull()
  })

  it("offers the platform's fiat, and coins only with a balance and in USD", () => {
    const ids = (o: ReturnType<typeof fundingOptions<typeof USD>>) => [
      o.fiat?.id,
      ...o.coins.map((c) => c.id),
    ]
    const base = { assets, holdings, platformId: "p1", priceCurrency: "USD" }
    expect(ids(fundingOptions(base))).toEqual(["usd", "usdt"])
    expect(ids(fundingOptions({ ...base, platformId: "p2" }))).toEqual(["usd"])
    expect(ids(fundingOptions({ ...base, platformId: "p2", keepAssetId: "usdt" }))).toEqual(["usd", "usdt"])
    expect(ids(fundingOptions({ ...base, priceCurrency: "TRY" }))).toEqual(["try"])
    expect(ids(fundingOptions({ ...base, platformId: "" }))).toEqual([undefined])
  })

  it("refuses a chosen source that cannot pay, giving back an edited leg", () => {
    const cash = { platformId: "p1", assetId: "usd" }
    const chosen = { ...args, fundingSource: cash, fundingPlatformName: "P1" }
    expect(fundingShortfall(chosen)).toBe(
      "Insufficient USD on P1 (1,000.00 available, 1,000.20 needed)",
    )
    expect(fundingShortfall({ ...chosen, existingChild: { ...cash, amount: "1" } })).toBeNull()
    expect(fundingShortfall({ ...chosen, fundingSource: null })).toBeNull()
  })
})

describe("checks", () => {
  it("limits a sell, not a buy, to the balance", () => {
    expect(exceedsBalance("sell", "5.5763", "5.5763")).toBe(false)
    expect(exceedsBalance("sell", "5.57631", "5.5763")).toBe(true)
    expect(exceedsBalance("buy", "100", "0")).toBe(false)
  })

  it("lets only a USD-priced crypto sell credit a stablecoin", () => {
    expect(canSettleInStablecoin(BTC, "USD")).toBe(true)
    expect(canSettleInStablecoin(BTC, "TRY")).toBe(false)
    expect(canSettleInStablecoin(USDT, "USD")).toBe(false)
    expect(canSettleInStablecoin(VOO, "USD")).toBe(false)
  })

  it("projects the row and its cash leg, minus what an edit replaces", () => {
    const funded = { ...buy, amount: "3", fundingSource: { platformId: "p1", assetId: "usd" } }
    const [short] = projectEntryNegatives(funded, holdings, assets)
    expect([short.assetId, short.balance.toFixed()]).toEqual(["usd", "-500.3"])
    expect(projectEntryNegatives(buy, holdings, assets)).toEqual([])
    const sell = { ...buy, type: "sell" as const, amount: "6" }
    expect(projectEntryNegatives(sell, holdings, assets)[0].balance.toFixed()).toBe("-0.4237")
  })
})
