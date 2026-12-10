import { describe, it, expect } from "vitest"
import { computePortfolioPnL } from "@/lib/pnl/portfolio"
import { computePositionGain } from "@/lib/pnl/heldIncome"
import { filterByPlatformIds } from "@/lib/owners"
import type { PortfolioPnL } from "@/lib/pnl/types"
import type { Transaction, PriceCache, ExchangeRate } from "@/types/database"
import type { HoldingWithDetails } from "@/lib/queries/holdings"
import {
  tx,
  buy,
  sell,
  transferIn,
  transferOut,
  taxCash,
  interestCash,
  dividendCash,
  dividendUnits,
  cashCredit,
  cashDebit,
  holding,
  prices,
  rate,
} from "./test-fixtures"

/**
 * Case-by-case engine tests — the worked numbers from docs/pnl-test-cases.md,
 * run against the real engine (computePortfolioPnL), not a re-implementation.
 * Every case also checks the reconciliation invariant
 *   value − net invested == unrealized + realized + income   (±$0.01)
 * which the usePnL dev-assert mirrors in the app.
 */

function run(
  transactions: Transaction[],
  holdings: HoldingWithDetails[],
  priceMap: Record<string, PriceCache>,
  rates: ExchangeRate[] = [],
): PortfolioPnL {
  return computePortfolioPnL({
    holdings,
    prices: priceMap,
    transactions,
    rates,
    snapshots: [],
  })
}

/** The reconciliation invariant must hold for every case. */
function expectReconciles(pnl: PortfolioPnL) {
  const moneyWeighted = pnl.totalCurrentValueUsd.minus(pnl.totalInvestedUsd)
  const decomposed = pnl.totalUnrealizedPnlUsd
    .plus(pnl.totalRealizedPnlUsd)
    .plus(pnl.totalIncomeUsd)
  expect(moneyWeighted.minus(decomposed).abs().toNumber()).toBeLessThanOrEqual(
    0.01,
  )
}

describe("P&L cases — unrealized & realized (USD)", () => {
  it("C1 — buy, price rises (pure unrealized)", () => {
    const pnl = run([buy(1, 100)], [holding({ balance: 1 })], prices({ ASSET: 120 }))
    expect(pnl.totalInvestedUsd.toNumber()).toBe(100)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(120)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(20)
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(0)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(0)
    expectReconciles(pnl)
  })

  it("C6 — sell (realized)", () => {
    const pnl = run(
      [buy(2, 100), sell(1, 150)],
      [holding({ balance: 1 })],
      prices({ ASSET: 150 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(50)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(150)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(50)
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(50)
    expectReconciles(pnl)
  })

  it("C9 — fully sold / house money (negative net invested)", () => {
    const pnl = run([buy(1, 100), sell(1, 130)], [], prices({ ASSET: 130 }))
    expect(pnl.totalInvestedUsd.toNumber()).toBe(-30)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(0)
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(30)
    expectReconciles(pnl)
  })

  it("withdraw the full principal — P&L $ stays put", () => {
    const pnl = run(
      [buy(1, 100), sell(0.5, 200)],
      [holding({ balance: 0.5 })],
      prices({ ASSET: 200 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(0)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(100)
    expectReconciles(pnl)
  })

  it("loss then withdrawal — −50%, not −100%", () => {
    const pnl = run([buy(1, 100), sell(1, 50)], [], prices({ ASSET: 50 }))
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(-50)
    expectReconciles(pnl)
  })

  it("FIFO ordering — oldest lot consumed first", () => {
    const pnl = run(
      [buy(1, 100), buy(1, 200), sell(1, 250)],
      [holding({ balance: 1 })],
      prices({ ASSET: 250 }),
    )
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(150) // 250 − 100, not − avg(150)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(50) // remaining 200 lot
    expectReconciles(pnl)
  })
})

describe("P&L cases — income (dividend / interest)", () => {
  it("C2 — interest as cash on a USD balance", () => {
    const pnl = run(
      [transferIn(100, 1), interestCash(5)],
      [holding({ balance: 105, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(100) // income neutral
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(105)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(5)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(0)
    expectReconciles(pnl)
  })

  it("C4 — interest reinvested as units (same answer as cash)", () => {
    const pnl = run(
      [buy(1, 100), dividendUnits(0.05, 100)],
      [holding({ balance: 1.05 })],
      prices({ ASSET: 100 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(100)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(105)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(0)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(5)
    expectReconciles(pnl)
  })

  it("C5 — dividend reinvested, then price rises (income + unrealized)", () => {
    const pnl = run(
      [buy(1, 100), dividendUnits(0.05, 100)],
      [holding({ balance: 1.05 })],
      prices({ ASSET: 120 }),
    )
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(126)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(21)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(5)
    expectReconciles(pnl)
  })

  it("income reinvested then fully sold at cost — counted once", () => {
    const pnl = run(
      [buy(1, 100), dividendUnits(0.05, 100), sell(1.05, 100)],
      [],
      prices({ ASSET: 100 }),
    )
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(0)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(5)
    expectReconciles(pnl)
  })

  it("income then withdrawn — still +5%", () => {
    const pnl = run(
      [transferIn(100, 1), interestCash(5), transferOut(5, 1)],
      [holding({ balance: 100, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(95)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(100)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(5)
    expectReconciles(pnl)
  })

  it("income on a losing position — income doesn't hide the loss", () => {
    const pnl = run(
      [buy(1, 100, { asset_id: "stock" }), dividendCash(5, { asset_id: "usd", related_asset_id: "stock" })],
      [
        holding({ balance: 1, ticker: "STOCK", assetId: "stock" }),
        holding({ balance: 5, ticker: "USD", isCurrency: true, assetId: "usd" }),
      ],
      prices({ STOCK: 80, USD: 1 }),
    )
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(85)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(-20)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(5)
    expect(pnl.totalInvestedUsd.toNumber()).toBe(100)
    expectReconciles(pnl)
  })
})

describe("P&L cases — fees", () => {
  it("fee on a buy is capitalized into cost basis (still held)", () => {
    const pnl = run(
      [buy(1, 100, { fee: 2, fee_currency: "USD" })],
      [holding({ balance: 1 })],
      prices({ ASSET: 120 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(102)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(18)
    expectReconciles(pnl)
  })

  it("fee on a sell reduces proceeds → realized", () => {
    const pnl = run(
      [buy(1, 100), sell(1, 150, { fee: 3, fee_currency: "USD" })],
      [],
      prices({ ASSET: 150 }),
    )
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(47)
    expect(pnl.totalInvestedUsd.toNumber()).toBe(-47)
    expectReconciles(pnl)
  })
})

describe("P&L cases — taxes", () => {
  it("C23 — tax charged to cash: pure loss, never a flow", () => {
    const pnl = run(
      [
        transferIn(1000, 1, { date: "2026-01-01" }),
        taxCash(50, { date: "2026-01-31" }),
      ],
      [holding({ balance: 950, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    // Net invested untouched by the tax — the charge is a cost, not a
    // withdrawal — so the 50 lost surfaces entirely as P&L. In fiat mode the
    // tax consumes lots and books the consumed cost as a realized loss
    // (docs/pnl-test-cases.md Case 23).
    expect(pnl.totalInvestedUsd.toNumber()).toBe(1000)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(950)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(0)
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(-50)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(0)
    expectReconciles(pnl)
  })
})

describe("P&L cases — currency / FX", () => {
  it("C7 — fiat FX is real P&L (EUR appreciating)", () => {
    const pnl = run(
      [transferIn(100, 1, { price_currency: "EUR", date: "2026-01-01" })],
      [holding({ balance: 100, ticker: "EUR", isCurrency: true })],
      prices({ EUR: 1.2 }),
      [rate("2026-01-01", { eur_usd: 1.1 })],
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBeCloseTo(110, 6)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(120, 6)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(10, 6)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(0)
    expectReconciles(pnl)
  })

  it("C8 — interest on a foreign balance (no double-count)", () => {
    const pnl = run(
      [
        transferIn(100, 1, { price_currency: "EUR", date: "2026-01-01" }),
        interestCash(5, { price_currency: "EUR", date: "2026-01-01" }),
      ],
      [holding({ balance: 105, ticker: "EUR", isCurrency: true })],
      prices({ EUR: 1.2 }),
      [rate("2026-01-01", { eur_usd: 1.1 })],
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBeCloseTo(110, 6) // income neutral
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(126, 6)
    expect(pnl.totalIncomeUsd.toNumber()).toBeCloseTo(5.5, 6)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(10.5, 6) // FX only, not income
    expect(pnl.totalCurrentValueUsd.minus(pnl.totalInvestedUsd).toNumber()).toBeCloseTo(16, 6)
    expectReconciles(pnl)
  })

  it("asset priced in TRY — native currency + FX together (BIST)", () => {
    const pnl = run(
      [buy(10, 100, { price_currency: "TRY", date: "2026-01-01" })],
      [holding({ balance: 10, ticker: "THYAO" })],
      prices({ THYAO: 5 }), // ₺150 @ USD/TRY 30
      [rate("2026-01-01", { usd_try: 25 })],
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBeCloseTo(40, 6) // ₺1000 / 25
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(50, 6)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(10, 6)
    expectReconciles(pnl)
  })
})

describe("P&L cases — invariant & known gaps", () => {
  it("C10 — reconciliation holds across a realistic mix", () => {
    // buy 2@100, sell 1@150 (realized), reinvested dividend 0.05u@100 (income),
    // price → 120 (unrealized).
    const pnl = run(
      [buy(2, 100), sell(1, 150), dividendUnits(0.05, 100)],
      [holding({ balance: 1.05 })],
      prices({ ASSET: 120 }),
    )
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(21)
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(50)
    expect(pnl.totalIncomeUsd.toNumber()).toBe(5)
    expectReconciles(pnl)
  })

  // KNOWN-FAILING (it.fails passes while the bug exists, flips to a real
  // failure once fixed — a tripwire). A standalone `fee` tx double-counts:
  // balance.ts drops value by the fee AND performance.ts adds it to net
  // invested, so a $5 fee cuts total P&L by $10 and breaks reconciliation.
  // Zero occurrences today; documented here with the CORRECT expected numbers.
  // See docs/pnl-test-cases.md Case 21.
  it.fails("standalone fee should be a single −fee hit and reconcile", () => {
    const pnl = run(
      [transferIn(100, 1), tx({ type: "fee", amount: 5, unit_price: 1 })],
      [holding({ balance: 95, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    // Correct: a $5 fee is a $5 loss, counted once.
    expect(
      pnl.totalCurrentValueUsd.minus(pnl.totalInvestedUsd).toNumber(),
    ).toBe(-5)
    expectReconciles(pnl)
  })
})

describe("P&L cases — FIFO on fiat (fiat mode, 0.12.0)", () => {
  it("C27 — fiat conversion realizes FX gain (EUR→USD)", () => {
    const pnl = run(
      [
        transferIn(100, 1, { price_currency: "EUR", date: "2026-01-01" }),
        // Conversion outflow: market USD value on the row (never a sell).
        transferOut(60, 1.2, { price_currency: "USD", date: "2026-02-01" }),
      ],
      [holding({ balance: 40, ticker: "EUR", isCurrency: true })],
      prices({ EUR: 1.25 }),
      [rate("2026-01-01", { eur_usd: 1.1 })],
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBeCloseTo(38, 6) // 110 − 72
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(50, 6)
    // FX gain locked by the conversion: 72 − 60 × 1.10.
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBeCloseTo(6, 6)
    // Remaining €40 lot at 1.10 → 50 − 44.
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(6, 6)
    // The split also lands on the EUR row itself, not just the totals.
    const eur = pnl.assetPnLs.find((a) => a.ticker === "EUR")!
    expect(eur.realizedPnlUsd.toNumber()).toBeCloseTo(6, 6)
    expect(eur.unrealizedPnlUsd.toNumber()).toBeCloseTo(6, 6)
    expectReconciles(pnl)
  })

  it("C28 — TRY spent on a platform-funded buy realizes the FX loss", () => {
    const pnl = run(
      [
        transferIn(30000, 1, {
          asset_id: "try",
          price_currency: "TRY",
          date: "2026-01-01",
        }),
        buy(10, 1500, {
          id: "fund-buy",
          asset_id: "fund",
          price_currency: "TRY",
          date: "2026-02-01",
        }),
        cashDebit(15000, {
          asset_id: "try",
          price_currency: "TRY",
          linked_tx_id: "fund-buy",
          date: "2026-02-01",
        }),
      ],
      [
        holding({ balance: 15000, ticker: "TRY", isCurrency: true, assetId: "try" }),
        holding({ balance: 10, ticker: "FUND", assetId: "fund" }),
      ],
      prices({ TRY: 1 / 30, FUND: 50 }),
      [rate("2026-01-01", { usd_try: 25 }), rate("2026-02-01", { usd_try: 30 })],
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBeCloseTo(1200, 6)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(1000, 6)
    // Debit market $500 − consumed cost $600 (₺15,000 @ 25).
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBeCloseTo(-100, 6)
    // Remaining ₺15,000: cost $600, value $500 (fund itself is flat).
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(-100, 6)
    expectReconciles(pnl)
  })

  it("C29 — estimated history: outflow before inflow stays neutral (USD)", () => {
    const pnl = run(
      [
        cashDebit(500, { date: "2026-01-01" }),
        transferIn(1000, 1, { date: "2026-01-02" }),
      ],
      [holding({ balance: 500, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(500)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(500)
    // No phantom ±$500 realized/unrealized split from the dry spend.
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(0)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(0)
    expectReconciles(pnl)
  })

  it("C30 — borrowed shortfall repaid at a different rate books the gap", () => {
    const pnl = run(
      [
        cashDebit(15000, { price_currency: "TRY", date: "2026-01-01" }),
        transferIn(15000, 1, { price_currency: "TRY", date: "2026-02-01" }),
      ],
      [holding({ balance: 0, ticker: "TRY", isCurrency: true })],
      prices({ TRY: 1 / 25 }),
      [rate("2026-01-01", { usd_try: 30 }), rate("2026-02-01", { usd_try: 25 })],
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBeCloseTo(100, 6) // −500 + 600
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(0)
    // Spent cheap TRY (borrowed at $500), restored expensive TRY ($600).
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBeCloseTo(-100, 6)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(0, 6)
    expectReconciles(pnl)
  })
})

describe("P&L cases — stablecoin-settled trades (USDT at the $1 peg)", () => {
  // Cash legs on a stablecoin holding: the debit consumes FIFO lots with no
  // realized P&L (docs/pnl-test-cases.md Case 24/25); the credit adds a $1 lot.
  const usdtBtc = (extra: Transaction[] = []) => [
    // Buy 1,000 USDT with external cash — $1,000 deployed.
    buy(1000, 1, { asset_id: "usdt", date: "2026-01-01" }),
    // Buy 0.01 BTC for $500, funded from the USDT holding.
    buy(0.01, 50000, { id: "btc-buy", asset_id: "btc", date: "2026-01-02" }),
    cashDebit(500, {
      asset_id: "usdt",
      linked_tx_id: "btc-buy",
      date: "2026-01-02",
    }),
    ...extra,
  ]

  it("C24 — buy funded from USDT: net invested unchanged at trade time", () => {
    const pnl = run(
      usdtBtc(),
      [
        holding({ balance: 500, assetId: "usdt", ticker: "USDT" }),
        holding({ balance: 0.01, assetId: "btc", ticker: "BTC" }),
      ],
      prices({ USDT: 1, BTC: 50000 }),
    )
    // The paired legs cancel: only the original $1,000 counts as deployed.
    expect(pnl.totalInvestedUsd.toNumber()).toBe(1000)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(1000)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(0)
    // No realized P&L on the USDT spend (peg convention).
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(0)
    expectReconciles(pnl)
  })

  it("C25 — round trip: sell BTC into USDT, realized stays on BTC only", () => {
    const pnl = run(
      usdtBtc([
        sell(0.01, 60000, {
          id: "btc-sell",
          asset_id: "btc",
          date: "2026-01-03",
        }),
        cashCredit(600, {
          asset_id: "usdt",
          linked_tx_id: "btc-sell",
          date: "2026-01-03",
        }),
      ]),
      [holding({ balance: 1100, assetId: "usdt", ticker: "USDT" })],
      prices({ USDT: 1, BTC: 60000 }),
    )
    expect(pnl.totalInvestedUsd.toNumber()).toBe(1000)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBe(1100)
    // The $100 gain is realized on BTC; the USDT lots (500 remaining + 600
    // credited, all at $1) match the balance exactly → zero unrealized.
    expect(pnl.totalRealizedPnlUsd.toNumber()).toBe(100)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBe(0)
    expectReconciles(pnl)
  })

  it("C26 — a de-peg surfaces as unrealized P&L on the USDT holding", () => {
    const pnl = run(
      usdtBtc(),
      [
        holding({ balance: 500, assetId: "usdt", ticker: "USDT" }),
        holding({ balance: 0.01, assetId: "btc", ticker: "BTC" }),
      ],
      prices({ USDT: 0.98, BTC: 50000 }),
    )
    // Legs book at the $1 peg, but value follows the live price:
    // 500 × 0.98 = $490 against a $500 basis → −$10 unrealized.
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(990, 6)
    expect(pnl.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(-10, 6)
    expectReconciles(pnl)
  })
})

// ─── Held income and the row's gain (Cases 31–36) ───────────────────
// Display-level figures built from lot origin (docs/pnl-test-cases.md Cases
// 31–36): paid cost = cost basis − held income; gain = value − paid cost;
// return on paid cost = gain ÷ paid cost (null when paid cost ≤ 0). The engine
// totals are unchanged, so every case still reconciles.

/** The single holding's row figures, read the way the Portfolio row does. */
function rowGain(pnl: PortfolioPnL) {
  expect(pnl.holdingPnLs).toHaveLength(1)
  const hp = pnl.holdingPnLs[0]
  const asset = pnl.assetPnLs[0]
  // The asset rollup carries the same held income as its only holding.
  expect(asset.heldIncomeUsd.toNumber()).toBeCloseTo(hp.heldIncomeUsd.toNumber(), 9)
  const g = computePositionGain(hp.costBasisUsd, hp.currentValueUsd, hp.heldIncomeUsd)
  return {
    heldIncomeUsd: hp.heldIncomeUsd.toNumber(),
    heldIncomeNative: hp.heldIncomeNative?.toNumber() ?? null,
    unrealizedUsd: hp.unrealizedPnlUsd.toNumber(),
    paidCostUsd: g.paidCostUsd.toNumber(),
    gainUsd: g.gainUsd.toNumber(),
    pct: g.returnOnPaidCostPct?.toNumber() ?? null,
  }
}

describe("P&L cases — held income and the row's gain", () => {
  it("C31 — USD cash earning 3%: paid cost 10,000, gain 300, 3.00%", () => {
    const pnl = run(
      [transferIn(10000, 1, { date: "2026-01-01" }), interestCash(300, { date: "2026-06-01" })],
      [holding({ balance: 10300, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    const r = rowGain(pnl)
    expect(r.unrealizedUsd).toBeCloseTo(0, 9) // the engine: interest is never unrealized
    expect(r.heldIncomeUsd).toBeCloseTo(300, 9)
    expect(r.paidCostUsd).toBeCloseTo(10000, 9)
    expect(r.gainUsd).toBeCloseTo(300, 9)
    expect(r.pct).toBeCloseTo(3, 9)
    expect(pnl.totalIncomeUsd.toNumber()).toBeCloseTo(300, 9) // income total unchanged
    expectReconciles(pnl)
  })

  it("C32 — TRY cash: FX loss net of interest reads −300.00 / −12.00%", () => {
    const pnl = run(
      [
        transferIn(100000, 1, { price_currency: "TRY", date: "2026-01-01" }),
        interestCash(10000, { price_currency: "TRY", date: "2026-06-01" }),
      ],
      [holding({ balance: 110000, ticker: "TRY", isCurrency: true })],
      prices({ TRY: 1 / 50 }),
      [rate("2026-01-01", { usd_try: 40 }), rate("2026-06-01", { usd_try: 45 })],
    )
    const r = rowGain(pnl)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(2200, 6)
    expect(r.unrealizedUsd).toBeCloseTo(-522.22, 2)
    expect(r.heldIncomeUsd).toBeCloseTo(222.22, 2)
    expect(r.heldIncomeNative).toBeCloseTo(10000, 9) // ₺ units of interest still held
    expect(r.paidCostUsd).toBeCloseTo(2500, 6)
    expect(r.gainUsd).toBeCloseTo(-300, 6)
    expect(r.pct).toBeCloseTo(-12, 6)
    expectReconciles(pnl)
  })

  it("C33 — partial consumption: a withdrawal eats the oldest lots first", () => {
    // Deposit 1,000, interest 100, deposit 500, withdraw 1,050: the withdrawal
    // consumes the 1,000 principal and 50 of the interest lot.
    const pnl = run(
      [
        transferIn(1000, 1, { date: "2026-01-01" }),
        interestCash(100, { date: "2026-02-01" }),
        transferIn(500, 1, { date: "2026-03-01" }),
        transferOut(1050, 1, { date: "2026-04-01" }),
      ],
      [holding({ balance: 550, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    const r = rowGain(pnl)
    expect(r.heldIncomeUsd).toBeCloseTo(50, 9) // only what remains of the income lot
    expect(r.paidCostUsd).toBeCloseTo(500, 9)
    expect(r.gainUsd).toBeCloseTo(50, 9)
    expect(r.pct).toBeCloseTo(10, 9)
    expect(pnl.totalIncomeUsd.toNumber()).toBeCloseTo(100, 9) // income total: full history
    expectReconciles(pnl)
  })

  it("C34 — a cash dividend paid by another asset is not held income", () => {
    const pnl = run(
      [
        transferIn(1000, 1, { date: "2026-01-01" }),
        dividendCash(40, { date: "2026-02-01", related_asset_id: "aapl" }),
      ],
      [holding({ balance: 1040, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    const r = rowGain(pnl)
    expect(r.heldIncomeUsd).toBe(0)
    expect(r.paidCostUsd).toBeCloseTo(1040, 9)
    expect(r.gainUsd).toBeCloseTo(0, 9)
    expect(r.pct).toBeCloseTo(0, 9)
    expectReconciles(pnl)
  })

  it("C35 — paid cost 0 (a holding made only of interest): no %", () => {
    const pnl = run(
      [interestCash(25, { date: "2026-01-01" })],
      [holding({ balance: 25, ticker: "USD", isCurrency: true })],
      prices({ USD: 1 }),
    )
    const r = rowGain(pnl)
    expect(r.paidCostUsd).toBeCloseTo(0, 9)
    expect(r.gainUsd).toBeCloseTo(25, 9)
    expect(r.pct).toBeNull()
    expectReconciles(pnl)
  })

  it("C36 — non-cash: staking interest on ETH counts as gain", () => {
    const pnl = run(
      [
        buy(1, 2000, { date: "2026-01-01" }),
        tx({ type: "interest", amount: 0.05, unit_price: 2400, date: "2026-03-01" }),
      ],
      [holding({ balance: 1.05, ticker: "ETH" })],
      prices({ ETH: 2500 }),
    )
    const r = rowGain(pnl)
    expect(pnl.totalCurrentValueUsd.toNumber()).toBeCloseTo(2625, 9)
    expect(r.unrealizedUsd).toBeCloseTo(505, 9) // engine: 2,625 − 2,120
    expect(r.heldIncomeUsd).toBeCloseTo(120, 9)
    expect(r.heldIncomeNative).toBeCloseTo(120, 9) // USD-priced: native = USD
    expect(r.paidCostUsd).toBeCloseTo(2000, 9)
    expect(r.gainUsd).toBeCloseTo(625, 9)
    expect(r.pct).toBeCloseTo(31.25, 9)
    expectReconciles(pnl)
  })
})

describe("P&L cases — cross-owner transfers (owner views, Component 22)", () => {
  // Owner A owns platform pA, owner B owns pB. An owner view is the engine
  // run on the rows of that owner's platforms only — scoped with the same
  // helper the app uses. Nothing in the engine knows about owners.
  const A = new Set(["pA"])
  const B = new Set(["pB"])

  function runScoped(
    transactions: Transaction[],
    holdings: HoldingWithDetails[],
    priceMap: Record<string, PriceCache>,
    rates: ExchangeRate[],
    scope: ReadonlySet<string> | null,
    currencyAssetIds?: ReadonlySet<string>,
  ): PortfolioPnL {
    return computePortfolioPnL({
      holdings: scope ? filterByPlatformIds(holdings, scope) : holdings,
      prices: priceMap,
      transactions: scope ? filterByPlatformIds(transactions, scope) : transactions,
      rates,
      snapshots: [],
      currencyAssetIds,
    })
  }

  it("C37 — non-fiat moved A → B: internal in Hane, withdrawal/deposit per owner", () => {
    // A buys 1 unit at $100, then moves it to B at carried cost ($100/unit,
    // the FIFO average the app pre-fills on both legs). Price now $150.
    const txs = [
      buy(1, 100, { platform_id: "pA", date: "2026-01-01" }),
      transferOut(1, 100, { id: "c37-out", platform_id: "pA", date: "2026-02-01", linked_tx_id: "c37-in" }),
      transferIn(1, 100, { id: "c37-in", platform_id: "pB", date: "2026-02-01", linked_tx_id: "c37-out" }),
    ]
    const hs = [holding({ balance: 1, platformId: "pB" })]
    const px = prices({ ASSET: 150 })

    const hane = runScoped(txs, hs, px, [], null)
    const a = runScoped(txs, hs, px, [], A)
    const b = runScoped(txs, hs, px, [], B)

    // Hane: the move is internal — net invested is the buy only, no realized.
    expect(hane.totalInvestedUsd.toNumber()).toBe(100)
    expect(hane.totalCurrentValueUsd.toNumber()).toBe(150)
    expect(hane.totalRealizedPnlUsd.toNumber()).toBe(0)
    expect(hane.totalUnrealizedPnlUsd.toNumber()).toBe(50)

    // A: bought $100, withdrew $100 at carried cost → nothing invested, no P&L.
    expect(a.totalInvestedUsd.toNumber()).toBe(0)
    expect(a.totalCurrentValueUsd.toNumber()).toBe(0)
    expect(a.totalRealizedPnlUsd.toNumber()).toBe(0)

    // B: a $100 deposit at carried cost, now worth $150.
    expect(b.totalInvestedUsd.toNumber()).toBe(100)
    expect(b.totalCurrentValueUsd.toNumber()).toBe(150)
    expect(b.totalUnrealizedPnlUsd.toNumber()).toBe(50)

    // Owners add up to the household.
    expect(a.totalInvestedUsd.plus(b.totalInvestedUsd).toNumber()).toBe(100)
    expect(a.totalCurrentValueUsd.plus(b.totalCurrentValueUsd).toNumber()).toBe(150)
    for (const p of [hane, a, b]) expectReconciles(p)
  })

  it("C37b — B sells after the move: realized lands on B, owners still add up", () => {
    const txs = [
      buy(2, 100, { platform_id: "pA", date: "2026-01-01" }),
      transferOut(1, 100, { platform_id: "pA", date: "2026-02-01" }),
      transferIn(1, 100, { platform_id: "pB", date: "2026-02-01" }),
      sell(0.5, 200, { platform_id: "pB", date: "2026-03-01" }),
    ]
    const hs = [
      holding({ balance: 1, platformId: "pA" }),
      holding({ balance: 0.5, platformId: "pB" }),
    ]
    const px = prices({ ASSET: 200 })

    const hane = runScoped(txs, hs, px, [], null)
    const a = runScoped(txs, hs, px, [], A)
    const b = runScoped(txs, hs, px, [], B)

    expect(hane.totalRealizedPnlUsd.toNumber()).toBe(50) // 0.5 × (200 − 100)
    expect(a.totalRealizedPnlUsd.toNumber()).toBe(0)
    expect(b.totalRealizedPnlUsd.toNumber()).toBe(50)
    // FIFO lots are per (asset, platform), so the split is additive too.
    for (const key of [
      "totalInvestedUsd",
      "totalCurrentValueUsd",
      "totalRealizedPnlUsd",
      "totalUnrealizedPnlUsd",
    ] as const) {
      expect(a[key].plus(b[key]).toNumber()).toBeCloseTo(hane[key].toNumber(), 9)
    }
    for (const p of [hane, a, b]) expectReconciles(p)
  })

  it("C38 — TRY moved A → B: invested and value add up; the FX realizes at the move", () => {
    // A deposits ₺30,000 at 30 ($1,000), moves all of it to B when USD/TRY
    // is 40 (legs at 1 TRY/unit = $750). Today USD/TRY is 50 → $600.
    const tryLeg = { asset_id: "try", price_currency: "TRY" }
    const txs = [
      transferIn(30000, 1, { ...tryLeg, platform_id: "pA", date: "2026-01-01" }),
      transferOut(30000, 1, { ...tryLeg, platform_id: "pA", date: "2026-02-01" }),
      transferIn(30000, 1, { ...tryLeg, platform_id: "pB", date: "2026-02-01" }),
    ]
    const hs = [
      holding({ balance: 30000, ticker: "TRY", isCurrency: true, assetId: "try", platformId: "pB" }),
    ]
    const px = prices({ TRY: 1 / 50 })
    const rt = [rate("2026-01-01", { usd_try: 30 }), rate("2026-02-01", { usd_try: 40 })]
    const fiat = new Set(["try"])

    const hane = runScoped(txs, hs, px, rt, null, fiat)
    const a = runScoped(txs, hs, px, rt, A, fiat)
    const b = runScoped(txs, hs, px, rt, B, fiat)

    // Hane: legs cancel; net invested is the deposit.
    expect(hane.totalInvestedUsd.toNumber()).toBeCloseTo(1000, 6)
    expect(hane.totalCurrentValueUsd.toNumber()).toBeCloseTo(600, 6)
    // Fiat legs record market-at-date, so the move locks A's FX loss to date
    // (750 − 1,000) even in Hane — the known fiat-transfer behaviour.
    expect(hane.totalRealizedPnlUsd.toNumber()).toBeCloseTo(-250, 6)
    expect(hane.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(-150, 6)

    // A: deposit $1,000, withdrawal $750.
    expect(a.totalInvestedUsd.toNumber()).toBeCloseTo(250, 6)
    expect(a.totalCurrentValueUsd.toNumber()).toBe(0)
    expect(a.totalRealizedPnlUsd.toNumber()).toBeCloseTo(-250, 6)
    // B: deposit $750, now $600.
    expect(b.totalInvestedUsd.toNumber()).toBeCloseTo(750, 6)
    expect(b.totalCurrentValueUsd.toNumber()).toBeCloseTo(600, 6)
    expect(b.totalUnrealizedPnlUsd.toNumber()).toBeCloseTo(-150, 6)

    expect(a.totalInvestedUsd.plus(b.totalInvestedUsd).toNumber()).toBeCloseTo(1000, 6)
    expect(a.totalCurrentValueUsd.plus(b.totalCurrentValueUsd).toNumber()).toBeCloseTo(600, 6)
    for (const p of [hane, a, b]) expectReconciles(p)
  })
})
