import { describe, it, expect } from "vitest"
import { deriveStockExposure } from "@/lib/dashboard/exposure"
import type { IndexCode } from "@/lib/constants/indexes"
import type { Asset, IndexConstituent, SnapshotBreakdown } from "@/types/database"

type ByAsset = SnapshotBreakdown["by_asset"]

function asset(
  category: string,
  ticker: string,
  tracksIndex: IndexCode | null = null,
): Asset {
  return {
    id: `id-${ticker}`,
    category,
    ticker,
    name: ticker,
    icon_url: null,
    tracks_index: tracksIndex,
  } as unknown as Asset
}

/** value_try = value_usd × 40, so TRY rolls up in parallel. */
function entry(ticker: string, valueUsd: number, platform = "P"): ByAsset[number] {
  return {
    ticker,
    name: ticker,
    platform,
    amount: 1,
    price_usd: valueUsd,
    value_usd: valueUsd,
    value_try: valueUsd * 40,
  }
}

function member(
  index_code: IndexCode,
  ticker: string,
  weight: number,
  as_of = "2026-12-04",
): IndexConstituent {
  return { index_code, ticker, name: ticker, weight, as_of, fetched_at: "" }
}

const ASSETS = [
  asset("stock_us", "NVDA"),
  asset("stock_us", "QQQM", "ndx100"),
  asset("stock_us", "SPYM", "sp500"),
  asset("fiat", "USD"),
]

const CONSTITUENTS = [
  member("ndx100", "NVDA", 0.09, "2026-12-07"),
  member("ndx100", "AAPL", 0.08, "2026-12-07"),
  member("sp500", "NVDA", 0.053),
  member("sp500", "AAPL", 0.08),
]

// NVDA direct 6,800 + QQQM 10,000 + SPYM 10,000 + cash 73,200 = 100,000.
const BY_ASSET = [
  entry("NVDA", 6800),
  entry("QQQM", 10000),
  entry("SPYM", 10000),
  entry("USD", 73200),
]

const row = (r: ReturnType<typeof deriveStockExposure>, key: string) =>
  r.rows.find((x) => x.key === key)

describe("deriveStockExposure", () => {
  it("combines direct and look-through", () => {
    const r = deriveStockExposure(BY_ASSET, ASSETS, CONSTITUENTS, 100000)
    const nvda = row(r, "NVDA")!
    expect(nvda.valueUsd).toBeCloseTo(8230, 6)
    expect(nvda.valueTry).toBeCloseTo(8230 * 40, 6)
    expect(nvda.directUsd).toBeCloseTo(6800, 6)
    expect(nvda.viaEtfUsd).toBeCloseTo(1430, 6)
    expect(nvda.sharePct).toBeCloseTo(8.23, 9)
    expect(nvda.directPct).toBeCloseTo(6.8, 9)
    expect(nvda.viaEtfPct).toBeCloseTo(1.43, 9)
    expect(nvda.contributions).toHaveLength(2)
    expect(nvda.contributions.find((c) => c.etfTicker === "QQQM")).toMatchObject({
      indexCode: "ndx100",
      indexWeight: 0.09,
    })
    expect(nvda.contributions.find((c) => c.etfTicker === "QQQM")!.valueUsd).toBeCloseTo(900, 6)
    expect(nvda.asset?.id).toBe("id-NVDA")
    expect(r.rows[0].key).toBe("NVDA") // sorted by value desc
  })

  it("look-through-only stock has no asset", () => {
    const r = deriveStockExposure(BY_ASSET, ASSETS, CONSTITUENTS, 100000)
    const aapl = row(r, "AAPL")!
    expect(aapl.asset).toBeNull()
    expect(aapl.ticker).toBe("AAPL")
    expect(aapl.valueUsd).toBeCloseTo(1600, 6)
    expect(aapl.directUsd).toBe(0)
  })

  it("does not list the ETFs themselves as rows", () => {
    const r = deriveStockExposure(BY_ASSET, ASSETS, CONSTITUENTS, 100000)
    expect(row(r, "QQQM")).toBeUndefined()
    expect(row(r, "SPYM")).toBeUndefined()
  })

  it("matches tickers across . and - forms", () => {
    const r = deriveStockExposure(
      [entry("BRK-B", 1000), entry("SPYM", 10000)],
      [asset("stock_us", "BRK-B"), asset("stock_us", "SPYM", "sp500")],
      [member("sp500", "BRK-B", 0.017)],
      11000,
    )
    expect(r.rows.filter((x) => x.key === "BRK-B")).toHaveLength(1)
    expect(row(r, "BRK-B")!.valueUsd).toBeCloseTo(1170, 6)

    const dotted = deriveStockExposure(
      [entry("BRK.B", 1000)],
      [asset("stock_us", "BRK.B")],
      [],
      1000,
    )
    expect(dotted.rows[0].key).toBe("BRK-B")
    expect(dotted.rows[0].ticker).toBe("BRK.B") // display keeps the asset's ticker
  })

  it("merges share classes", () => {
    const r = deriveStockExposure(
      [entry("GOOG", 500), entry("QQQM", 10000)],
      [asset("stock_us", "GOOG"), asset("stock_us", "QQQM", "ndx100")],
      [member("ndx100", "GOOGL", 0.1)],
      10500,
    )
    expect(r.rows).toHaveLength(1)
    expect(r.rows[0].key).toBe("GOOGL")
    expect(r.rows[0].valueUsd).toBeCloseTo(1500, 6)
  })

  it("sums an ETF held on several platforms", () => {
    const split = deriveStockExposure(
      [entry("NVDA", 6800), entry("QQQM", 6000, "A"), entry("QQQM", 4000, "B"), entry("SPYM", 10000), entry("USD", 73200)],
      ASSETS,
      CONSTITUENTS,
      100000,
    )
    expect(row(split, "NVDA")!.valueUsd).toBeCloseTo(8230, 6)
    expect(row(split, "NVDA")!.contributions).toHaveLength(2)
  })

  it("skips unknown tickers", () => {
    const r = deriveStockExposure(
      [...BY_ASSET, entry("GHOST", 500)],
      ASSETS,
      CONSTITUENTS,
      100500,
    )
    expect(row(r, "GHOST")).toBeUndefined()
    for (const x of r.rows) {
      expect(Number.isFinite(x.valueUsd)).toBe(true)
      expect(Number.isFinite(x.sharePct)).toBe(true)
    }
  })

  it("keeps an ETF visible when its index has no data", () => {
    const r = deriveStockExposure(
      BY_ASSET,
      ASSETS,
      CONSTITUENTS.filter((c) => c.index_code !== "ndx100"),
      100000,
    )
    const qqqm = row(r, "QQQM")!
    expect(qqqm.ticker).toBe("QQQM")
    expect(qqqm.directUsd).toBeCloseTo(10000, 6)
    expect(qqqm.asset?.id).toBe("id-QQQM")
    expect(qqqm.notLookedThrough).toBe("ndx100")
    expect(row(r, "NVDA")!.notLookedThrough).toBeNull()
    expect(r.missingIndexes).toEqual(["ndx100"])
    expect(row(r, "NVDA")!.valueUsd).toBeCloseTo(6800 + 530, 6)
  })

  it("excludes crypto, gold, fiat and funds from rows", () => {
    const r = deriveStockExposure(
      [entry("BTC", 100), entry("PAXG", 100), entry("USD", 100), entry("TI1", 100), entry("THYAO.IS", 100)],
      [asset("crypto", "BTC"), asset("gold", "PAXG"), asset("fiat", "USD"), asset("fund", "TI1"), asset("stock_bist", "THYAO.IS")],
      [],
      500,
    )
    expect(r.rows.map((x) => x.ticker)).toEqual(["THYAO.IS"])
    expect(r.rows[0].sharePct).toBeCloseTo(20, 9)
  })

  it("never matches a BIST stock to a US index member", () => {
    const r = deriveStockExposure(
      [entry("KO", 300), entry("SPYM", 10000)],
      [asset("stock_bist", "KO"), asset("stock_us", "SPYM", "sp500")],
      [member("sp500", "KO", 0.003)],
      10300,
    )
    const ko = r.rows.filter((x) => x.ticker === "KO")
    expect(ko).toHaveLength(2)
    expect(ko.find((x) => x.asset !== null)!.valueUsd).toBeCloseTo(300, 6)
    expect(ko.find((x) => x.asset === null)!.valueUsd).toBeCloseTo(30, 6)
  })

  it("zero total gives zero shares", () => {
    const r = deriveStockExposure(BY_ASSET, ASSETS, CONSTITUENTS, 0)
    for (const x of r.rows) {
      expect(x.sharePct).toBe(0)
      expect(x.directPct).toBe(0)
      expect(x.viaEtfPct).toBe(0)
    }
  })

  it("asOf is the oldest index date in use", () => {
    const r = deriveStockExposure(BY_ASSET, ASSETS, CONSTITUENTS, 100000)
    expect(r.asOf).toBe("2026-12-04")
    const qOnly = deriveStockExposure(
      [entry("QQQM", 10000)],
      ASSETS,
      CONSTITUENTS,
      10000,
    )
    expect(qOnly.asOf).toBe("2026-12-07")
    const noEtf = deriveStockExposure([entry("NVDA", 1)], ASSETS, CONSTITUENTS, 1)
    expect(noEtf.asOf).toBeNull()
    expect(noEtf.missingIndexes).toEqual([])
  })
})
