import { describe, expect, it } from "vitest"
import type { AssetGroup, EnrichedAsset } from "@/hooks/usePortfolio"
import { groupRows } from "./groupRows"

const asset = (ticker: string, category: string, currentValueUsd: number, children?: EnrichedAsset[]) =>
  ({ id: ticker, ticker, name: ticker, category, currentValueUsd, children }) as EnrichedAsset
const group = (key: string, assets: EnrichedAsset[]) =>
  ({ key, label: key, assets }) as AssetGroup

const groups = [
  group("fiat", [asset("TRY", "fiat", 10, [asset("USDT", "crypto", 30)]), asset("USD", "fiat", 20)]),
  group("stock_us", [asset("VOO", "stock_us", 40)]),
  group("stock_bist", [asset("ASELS.IS", "stock_bist", 50)]),
  group("crypto", [asset("XAUT", "crypto", 5)]),
]
const shown = (query: string) =>
  groupRows(groups, query).map((g) => [g.label, ...g.rows.map((r) => r.ticker)])

describe("groupRows", () => {
  it("groups by the classes Home uses, each row once, largest first", () => {
    expect(shown("")).toEqual([
      ["Stocks", "ASELS.IS", "VOO"],
      ["Cash", "USDT", "USD", "TRY"],
      ["Gold", "XAUT"],
    ])
  })
  it("finds a nested row and drops emptied classes", () => {
    expect(shown("usdt")).toEqual([["Cash", "USDT"]])
    expect(shown("none")).toEqual([])
  })
})
