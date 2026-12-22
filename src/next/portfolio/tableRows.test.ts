import { describe, expect, it } from "vitest"
import type { AssetGroup, EnrichedAsset } from "@/hooks/usePortfolio"
import { DEFAULT_SORT, nextSort, sumRows, tableGroups, type Sort } from "./tableRows"

const asset = (ticker: string, category: string, value: number, more: Partial<EnrichedAsset> = {}) =>
  ({
    id: ticker, ticker, name: ticker, category, currentValueUsd: value, allocationPct: value / 10,
    totalBalance: 1, gainUsd: 0, taxAccrualUsd: 0, dailyReturnUsd: 0, dailyDenomUsd: 0, paidCostUsd: 1, ...more,
  }) as EnrichedAsset

const groups = [{
  assets: [
    asset("AAPL", "stock_us", 300, { gainUsd: 10, dailyReturnUsd: -1 }),
    asset("VOO", "stock_us", 100, { gainUsd: 90, dailyReturnUsd: 3 }),
    // Taxed at source: its gain is 40 after tax.
    asset("TI1", "fund", 600, { gainUsd: 100, taxAccrualUsd: 60 }),
  ],
}] as AssetGroup[]

const listed = (sort: Sort, query = "") =>
  tableGroups(groups, query, sort, "category").map((g) => [g.label, ...g.rows.map((r) => r.ticker)])

describe("portfolio table", () => {
  it("keeps the classes only while sorted by value", () => {
    expect(listed(DEFAULT_SORT)).toEqual([["Cash", "TI1"], ["Stocks", "AAPL", "VOO"]])
    expect(listed({ key: "value", desc: false })).toEqual([["Stocks", "VOO", "AAPL"], ["Cash", "TI1"]])
    expect(listed({ key: "share", desc: true })).toEqual([[undefined, "TI1", "AAPL", "VOO"]])
  })

  it("keeps the places whatever it is sorted by", () => {
    const places = [
      { key: "a", label: "Bank", assets: [groups[0].assets[1]] },
      { key: "b", label: "Broker", assets: groups[0].assets.slice(0, 2) },
    ] as AssetGroup[]
    expect(tableGroups(places, "", { key: "gain", desc: true }, "platform")
      .map((g) => [g.label, ...g.rows.map((r) => r.ticker)]),
    ).toEqual([["Broker", "VOO", "AAPL"], ["Bank", "VOO"]])
  })

  it("sorts by the gain it shows, after tax", () => {
    expect(listed({ key: "gain", desc: true })).toEqual([[undefined, "VOO", "TI1", "AAPL"]])
  })

  it("sorts lira unit costs by the lira paid, not by the dollars of the day", () => {
    const lira = { nativeCurrency: "TRY", currentPriceUsd: 5, currentPriceTry: 200 } as const
    const rows = [{ assets: [
      asset("OLD", "stock_bist", 1, { ...lira, paidCostNative: 100, paidCostUsd: 5 }),
      asset("NEW", "stock_bist", 1, { ...lira, paidCostNative: 120, paidCostUsd: 3 }),
    ] }] as AssetGroup[]
    expect(tableGroups(rows, "", { key: "cost", desc: true }, "category")[0].rows.map((r) => r.ticker)).toEqual(["NEW", "OLD"])
  })

  it("sorts what the search left", () => {
    expect(listed({ key: "asset", desc: false }, "a")).toEqual([[undefined, "AAPL"]])
    expect(listed({ key: "today", desc: true }, "zzz")).toEqual([])
  })

  it("starts a new column with the largest, names with A, and turns on a repeat", () => {
    expect(nextSort(DEFAULT_SORT, "gain")).toEqual({ key: "gain", desc: true })
    expect(nextSort(DEFAULT_SORT, "asset")).toEqual({ key: "asset", desc: false })
    expect(nextSort(DEFAULT_SORT, "value")).toEqual({ key: "value", desc: false })
  })

  it("adds up what the rows show", () => {
    expect(sumRows(groups[0].assets)).toMatchObject({ valueUsd: 1000, sharePct: 100, todayUsd: 2, gainUsd: 140 })
  })

  it("takes a sum's percent over the summed base, not the average of the rows", () => {
    const rows = [
      asset("AAPL", "stock_us", 300, { gainUsd: 100, paidCostUsd: 200, dailyReturnUsd: -10, dailyDenomUsd: 310 }),
      // 40 after tax.
      asset("TI1", "fund", 900, { gainUsd: 100, taxAccrualUsd: 60, paidCostUsd: 800, dailyReturnUsd: 50, dailyDenomUsd: 90 }),
    ]
    expect(sumRows(rows)).toMatchObject({ gainPct: 14, todayPct: 10 })
    expect(sumRows([asset("GIFT", "crypto", 50, { gainUsd: 50, paidCostUsd: 0 })]))
      .toMatchObject({ gainUsd: 50, gainPct: null, todayPct: null })
  })
})
