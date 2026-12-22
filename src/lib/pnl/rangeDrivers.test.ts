import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { useDashboardHero, type DashboardHeroData } from "@/hooks/useDashboardHero"
import { bn, BN_ZERO } from "@/lib/config"
import { computeCurrentInvestedUsd, type TimeRange } from "@/lib/performance"
import { computeRangeDrivers } from "@/lib/pnl/rangeDrivers"
import {
  buy, cashCredit, cashDebit, dividendCash, interestCash, sell, snapshot,
  taxCash, transferIn, transferOut, tx,
} from "@/lib/pnl/test-fixtures"
import type { Transaction } from "@/types/database"

// The drivers are pinned to the real hero hook, not to a copy of its rules.
const ledger = vi.hoisted(() => ({ transactions: [] as unknown[] }))
vi.mock("@/contexts/TransactionDataContext", () => ({
  useTransactionData: () => ({ rates: [] }),
}))
vi.mock("@/hooks/useOwnerScope", () => ({
  useOwnerScope: () => ({ transactions: ledger.transactions }),
}))

const RANGES: TimeRange[] = ["1D", "1W", "1M", "1Y", "ALL"]
const ASSETS = [
  { id: "aapl", ticker: "AAPL" },
  { id: "btc", ticker: "BTC" },
  { id: "usd", ticker: "USD" },
  { id: "twin-a", ticker: "TWIN" },
  { id: "twin-b", ticker: "TWIN" },
]
const OPENING = [
  buy(10, 100, { asset_id: "aapl", date: "2026-05-20" }),
  transferIn(500, 1, { asset_id: "usd", date: "2026-05-20" }),
]
const START = [
  { ticker: "AAPL", value_usd: 1100 },
  { ticker: "USD", value_usd: 500 },
]

interface Case {
  /** The event, on a given date. */
  event: (date: string) => Transaction[]
  /** Live value per asset id. */
  now: Record<string, number>
  start?: typeof START
  /** Expected 1M drivers, the event falling inside the month. */
  expected: Record<string, number>
}

const CASES: Record<string, Case> = {
  "a buy funded from cash": {
    event: (date) => [
      buy(1, 200, { id: "b", asset_id: "btc", date, fee: 2 }),
      cashDebit(202, { asset_id: "usd", linked_tx_id: "b", date }),
    ],
    now: { aapl: 1150, btc: 210, usd: 298 },
    expected: { AAPL: 50, BTC: 8, USD: 0 },
  },
  "an external deposit": {
    event: (date) => [transferIn(1000, 1, { asset_id: "usd", date })],
    now: { aapl: 1150, usd: 1500 },
    expected: { AAPL: 50, USD: 0 },
  },
  "a sale": {
    event: (date) => [
      sell(5, 120, { id: "s", asset_id: "aapl", date, fee: 1 }),
      cashCredit(599, { asset_id: "usd", linked_tx_id: "s", date }),
    ],
    now: { aapl: 590, usd: 1099 },
    // 590 − 1100 + (600 − 1): the fee is part of the asset's result.
    expected: { AAPL: 89, USD: 0 },
  },
  "a dividend and interest": {
    event: (date) => [
      dividendCash(12, { asset_id: "usd", related_asset_id: "aapl", date }),
      interestCash(3, { asset_id: "usd", date }),
    ],
    now: { aapl: 1100, usd: 515 },
    expected: { AAPL: 0, USD: 15 },
  },
  "a fee and a tax": {
    event: (date) => [
      tx({ type: "fee", amount: 4, unit_price: 1, total_cost: 4, asset_id: "usd", date }),
      taxCash(6, { asset_id: "usd", date }),
    ],
    now: { aapl: 1100, usd: 490 },
    // The engine books a standalone fee as capital put in, on top of the cash
    // it took: 490 − 500 − 4.
    expected: { AAPL: 0, USD: -14 },
  },
  "a transfer between platforms": {
    event: (date) => [
      transferOut(4, 100, { asset_id: "aapl", platform_id: "p1", date }),
      transferIn(4, 100, { asset_id: "aapl", platform_id: "p2", date }),
    ],
    now: { aapl: 1130, usd: 500 },
    expected: { AAPL: 30, USD: 0 },
  },
  "an asset fully sold": {
    event: (date) => [
      sell(10, 115, { id: "s", asset_id: "aapl", date }),
      cashCredit(1150, { asset_id: "usd", linked_tx_id: "s", date }),
    ],
    now: { usd: 1650 },
    expected: { AAPL: 50, USD: 0 },
  },
  "a new asset bought with outside money": {
    event: (date) => [buy(1, 300, { asset_id: "btc", date })],
    now: { aapl: 1100, usd: 500, btc: 260 },
    expected: { AAPL: 0, BTC: -40, USD: 0 },
  },
  "two assets sharing a ticker": {
    event: (date) => [buy(1, 50, { asset_id: "twin-b", date })],
    start: [...START, { ticker: "TWIN", value_usd: 80 }],
    now: { aapl: 1100, usd: 500, "twin-a": 90, "twin-b": 55 },
    expected: { AAPL: 0, TWIN: 15, USD: 0 },
  },
}

function run(c: Case, date: string, timeRange: TimeRange) {
  const start = c.start ?? START
  const snapshots = [
    snapshot("2026-06-01", [{ ticker: "AAPL", value_usd: 990 }, { ticker: "USD", value_usd: 500 }]),
    snapshot("2026-07-28", start),
    snapshot("2026-08-20", start),
    snapshot("2026-08-31", start.map((e) => ({ ...e, value_usd: e.value_usd * 1.01 }))),
  ]
  const transactions = [...OPENING, ...c.event(date)]
  ledger.transactions = transactions
  const holdings = Object.entries(c.now).map(([assetId, value]) => ({
    assetId,
    ticker: ASSETS.find((a) => a.id === assetId)!.ticker,
    currentValueUsd: bn(value),
  }))
  const valueUsd = holdings.reduce((sum, h) => sum.plus(h.currentValueUsd), BN_ZERO).toNumber()

  let hero!: DashboardHeroData
  function Probe({ report }: { report: (data: DashboardHeroData) => void }) {
    report(useDashboardHero({
      snapshots, intradaySnapshots: [], currentValueUsd: valueUsd, currentValueTry: 0,
      viewMode: "pnl", timeRange, measure: "mwr", usdTry: 0,
      currentPnlUsd: valueUsd - computeCurrentInvestedUsd(transactions, []),
    }))
    return null
  }
  renderToStaticMarkup(createElement(Probe, { report: (data) => { hero = data } }))

  const drivers = computeRangeDrivers({
    timeRange, startDate: hero.chartData[0].date, holdings, assets: ASSETS,
    snapshots, transactions, rates: [],
  })!
  return { hero, drivers }
}

describe("computeRangeDrivers", () => {
  beforeAll(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-09-01T12:00:00Z"))
  })
  afterAll(() => vi.useRealTimers())

  for (const [name, c] of Object.entries(CASES)) {
    it(`${name}: each asset's own change over a month`, () => {
      const { drivers } = run(c, "2026-08-25T00:00:00Z", "1M")
      const got = Object.fromEntries(drivers.map((d) => [d.ticker, +d.changeUsd.toFixed(6)]))
      expect(got).toEqual(c.expected)
    })

    // Inside the range, on the start snapshot's day, late that day in UTC
    // (already the next day at home), and today.
    it.each([
      "2026-08-25T00:00:00Z", "2026-08-31T09:00:00Z", "2026-08-31T22:30:00Z",
      "2026-07-28T22:30:00Z", "2026-09-01T08:00:00Z",
    ])(`${name} on %s: all assets add up to the hero's change`, (date) => {
      for (const range of RANGES) {
        const { hero, drivers } = run(c, date, range)
        const sum = drivers.reduce((s, d) => s.plus(d.changeUsd), BN_ZERO).toNumber()
        expect(sum, range).toBeCloseTo(hero.delta.usd, 8)
      }
    })
  }

  it("lists the largest move first, gain or loss", () => {
    const { drivers } = run(CASES["a new asset bought with outside money"], "2026-08-25", "ALL")
    expect(drivers.map((d) => d.ticker)).toEqual(["AAPL", "BTC", "USD"])
  })

  it("is null when the start snapshot has no per-asset rows", () => {
    const bare = { ...snapshot("2026-08-20", START), breakdown: null }
    for (const timeRange of ["1D", "1M"] as const) {
      expect(computeRangeDrivers({
        timeRange, startDate: "2026-08-20", holdings: [], assets: ASSETS,
        snapshots: [bare], transactions: OPENING, rates: [],
      })).toBeNull()
    }
  })
})
