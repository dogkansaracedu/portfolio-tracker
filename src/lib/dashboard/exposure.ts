import type { IndexCode } from "@/lib/constants/indexes"
import { canonicalTicker } from "@/lib/tickers"
import type { Asset, IndexConstituent, SnapshotBreakdown } from "@/types/database"

/** One ETF's share of a stock's look-through value. */
export interface ExposureContribution {
  etfTicker: string
  indexCode: IndexCode
  /** Fraction, 0–1. */
  indexWeight: number
  valueUsd: number
  valueTry: number
}

/** One stock's combined exposure: direct holding + what comes through ETFs. */
export interface StockExposureRow {
  /** Canonical ticker (lib/tickers) — the join key. */
  key: string
  /** The asset's own ticker when held directly, else the canonical one. */
  ticker: string
  /** Set when held directly (or an ETF that can't be looked through). */
  asset: Asset | null
  /** Set on an ETF row whose index has no constituent data: its value is the
   *  ETF itself, not direct exposure to a stock. */
  notLookedThrough: IndexCode | null
  valueUsd: number
  valueTry: number
  directUsd: number
  viaEtfUsd: number
  /** Percent of total portfolio value. */
  sharePct: number
  directPct: number
  viaEtfPct: number
  contributions: ExposureContribution[]
}

export interface StockExposureResult {
  /** Every stock, largest value first (the card shows the top few). */
  rows: StockExposureRow[]
  /** Oldest constituent date among the indexes held ETFs are looked through,
   *  or null when no ETF is looked through. */
  asOf: string | null
  /** Indexes a held ETF tracks but that have no constituent data. */
  missingIndexes: IndexCode[]
}

export const EMPTY_STOCK_EXPOSURE: StockExposureResult = {
  rows: [],
  asOf: null,
  missingIndexes: [],
}

const STOCK_CATEGORIES = new Set(["stock_us", "stock_bist"])

interface Acc {
  key: string
  ticker: string
  asset: Asset | null
  notLookedThrough: IndexCode | null
  directUsd: number
  directTry: number
  viaEtfUsd: number
  viaEtfTry: number
  contributions: ExposureContribution[]
}

/**
 * Stock exposure (GLOSSARY.md#stock-exposure): for each stock,
 * direct value + Σ over index-tracking ETFs of ETF value × the stock's index
 * weight, as a share of the portfolio total.
 *
 * Values come from the latest snapshot's per-(asset, platform) entries, the
 * same source as the other dashboard cards; plain `number` math, like
 * deriveAllocationSlices (render-only aggregation of snapshot floats). An ETF
 * whose index has no constituents is kept as its own row so its value never
 * disappears; tickers with no matching asset are skipped.
 */
export function deriveStockExposure(
  byAsset: SnapshotBreakdown["by_asset"],
  assets: Asset[],
  constituents: IndexConstituent[],
  totalValueUsd: number,
): StockExposureResult {
  const assetByTicker = new Map<string, Asset>()
  for (const a of assets) assetByTicker.set(a.ticker, a)

  const membersByIndex = new Map<IndexCode, IndexConstituent[]>()
  for (const c of constituents) {
    const list = membersByIndex.get(c.index_code) ?? []
    list.push(c)
    membersByIndex.set(c.index_code, list)
  }

  // Sum per asset first: one asset can sit on several platforms.
  const valueByAsset = new Map<Asset, { usd: number; try: number }>()
  for (const e of byAsset) {
    const asset = assetByTicker.get(e.ticker)
    if (!asset) continue
    const cur = valueByAsset.get(asset) ?? { usd: 0, try: 0 }
    cur.usd += e.value_usd
    cur.try += e.value_try
    valueByAsset.set(asset, cur)
  }

  const acc = new Map<string, Acc>()
  const slot = (key: string, ticker: string): Acc => {
    let a = acc.get(key)
    if (!a) {
      a = { key, ticker, asset: null, notLookedThrough: null, directUsd: 0, directTry: 0, viaEtfUsd: 0, viaEtfTry: 0, contributions: [] }
      acc.set(key, a)
    }
    return a
  }
  // Index members are US-listed; a BIST stock gets its own key so a shared
  // ticker (e.g. a BIST "KO") never merges into a US member's row.
  const directKey = (asset: Asset) =>
    asset.category === "stock_bist" ? `BIST:${canonicalTicker(asset.ticker)}` : canonicalTicker(asset.ticker)
  const addDirect = (asset: Asset, v: { usd: number; try: number }) => {
    const a = slot(directKey(asset), asset.ticker)
    a.asset = asset
    a.ticker = asset.ticker
    a.directUsd += v.usd
    a.directTry += v.try
  }

  const missing = new Set<IndexCode>()
  const usedDates: string[] = []

  for (const [asset, v] of valueByAsset) {
    const index = asset.tracks_index
    if (index) {
      const members = membersByIndex.get(index)
      if (!members || members.length === 0) {
        missing.add(index)
        addDirect(asset, v)
        slot(directKey(asset), asset.ticker).notLookedThrough = index
        continue
      }
      for (const m of members) {
        const a = slot(m.ticker, m.ticker)
        const usd = v.usd * m.weight
        const tryValue = v.try * m.weight
        a.viaEtfUsd += usd
        a.viaEtfTry += tryValue
        a.contributions.push({
          etfTicker: asset.ticker,
          indexCode: index,
          indexWeight: m.weight,
          valueUsd: usd,
          valueTry: tryValue,
        })
        usedDates.push(m.as_of)
      }
      continue
    }
    if (STOCK_CATEGORIES.has(asset.category)) addDirect(asset, v)
  }

  const pct = (usd: number) => (totalValueUsd > 0 ? (usd / totalValueUsd) * 100 : 0)

  const rows: StockExposureRow[] = [...acc.values()].map((a) => {
    const valueUsd = a.directUsd + a.viaEtfUsd
    return {
      key: a.key,
      ticker: a.ticker,
      asset: a.asset,
      notLookedThrough: a.notLookedThrough,
      valueUsd,
      valueTry: a.directTry + a.viaEtfTry,
      directUsd: a.directUsd,
      viaEtfUsd: a.viaEtfUsd,
      sharePct: pct(valueUsd),
      directPct: pct(a.directUsd),
      viaEtfPct: pct(a.viaEtfUsd),
      contributions: a.contributions,
    }
  })
  rows.sort((x, y) => y.valueUsd - x.valueUsd)

  return {
    rows,
    asOf: usedDates.length > 0 ? usedDates.reduce((m, d) => (d < m ? d : m)) : null,
    missingIndexes: [...missing],
  }
}
