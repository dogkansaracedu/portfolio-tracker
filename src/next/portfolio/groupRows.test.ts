import { describe, expect, it } from "vitest"
import type { AssetGroup, EnrichedAsset } from "@/hooks/usePortfolio"
import { groupRows } from "./groupRows"

const asset = (ticker: string, currentValueUsd: number, children?: EnrichedAsset[]) =>
  ({ id: ticker, ticker, name: ticker, currentValueUsd, children }) as EnrichedAsset
const group = (key: string, assets: EnrichedAsset[]) =>
  ({ key, label: key, assets }) as AssetGroup

const groups = [
  group("fiat", [asset("TRY", 10, [asset("FUND", 30)]), asset("USD", 20)]),
  group("gold", [asset("GOLD", 5)]),
]
const tickers = (query: string) =>
  groupRows(groups, query).map((g) => g.rows.map((r) => r.ticker))

describe("groupRows", () => {
  it("lists a nested cash equivalent once, by value", () => {
    expect(tickers("")).toEqual([["FUND", "USD", "TRY"], ["GOLD"]])
  })
  it("finds a nested row and drops emptied groups", () => {
    expect(tickers("fund")).toEqual([["FUND"]])
    expect(tickers("none")).toEqual([])
  })
})
