import { bn, homeDayIso } from "@/lib/config"
import { computePortfolioPnL } from "@/lib/pnl/portfolio"
import { summarizePnLTotals } from "@/lib/pnl/totals"
import { computePnLTimeSeries, sortSnapshotsAsc } from "@/lib/performance"
import { deriveAllocationSlices } from "@/lib/dashboard/allocation"
import type { HoldingWithDetails } from "@/lib/queries/holdings"
import type { Asset, ExchangeRate, PriceCache, Snapshot, Transaction } from "@/types/database"

/** Everything the app's P&L engine reads, loaded for one user. */
export interface PortfolioData {
  holdings: HoldingWithDetails[]
  prices: Record<string, PriceCache>
  transactions: Transaction[]
  rates: ExchangeRate[]
  snapshots: Snapshot[]
  assets: Asset[]
}

const money = (v: { toFixed(dp: number): string }) => Number(v.toFixed(2))

function latestUsdTry(rates: ExchangeRate[]): number | null {
  let best: ExchangeRate | null = null
  for (const r of rates) if (!best || r.date > best.date) best = r
  return best ? Number(best.usd_try) : null
}

function run(data: PortfolioData) {
  return computePortfolioPnL({
    holdings: data.holdings,
    prices: data.prices,
    transactions: data.transactions,
    rates: data.rates,
    snapshots: sortSnapshotsAsc(data.snapshots),
    currencyAssetIds: new Set(data.assets.filter((a) => a.is_currency).map((a) => a.id)),
  })
}

/** Held positions per (asset, platform), valued by the app's P&L engine.
 *  `label` turns a platform id into the label of the caller's owner view
 *  (default: the platform's name); `platformId` keeps one platform. */
export function listHoldings(
  data: PortfolioData,
  opts: { label?: (platformId: string) => string | null; platformId?: string } = {},
) {
  const pnl = run(data)
  const balanceByKey = new Map(data.holdings.map((h) => [`${h.asset_id}|${h.platform_id}`, h]))
  return pnl.holdingPnLs
    .filter((h) => !opts.platformId || h.platformId === opts.platformId)
    .map((h) => {
      const holding = balanceByKey.get(`${h.assetId}|${h.platformId}`)
      return {
        asset: h.ticker,
        name: holding?.assets.name ?? h.ticker,
        category: h.category,
        platform: opts.label?.(h.platformId) ?? h.platformName,
        quantity: holding ? bn(holding.balance).toFixed() : null,
        value_usd: money(h.currentValueUsd),
        cost_basis_usd: money(h.costBasisUsd),
        unrealized_pnl_usd: money(h.unrealizedPnlUsd),
      }
    })
    .sort((a, b) => b.value_usd - a.value_usd)
}

/**
 * Totals, allocation and an optional period P&L, all from the app's own code:
 * totals from the P&L engine (Total P&L = value − net invested), allocation
 * from the latest snapshot like the Dashboard, and period P&L as the change in
 * (value − net invested) between the snapshot closing the day before `from`
 * and `to` (live "now" when `to` is today or omitted) — the Dashboard hero's
 * P&L-mode delta, so deposits and withdrawals in the period are neutral.
 */
export function portfolioSummary(
  data: PortfolioData,
  period?: { from: string; to?: string },
) {
  const pnl = run(data)
  const { totalPnlUsd } = summarizePnLTotals(pnl)
  const usdTry = latestUsdTry(data.rates)
  const snaps = sortSnapshotsAsc(data.snapshots)
  const latest = snaps[snaps.length - 1]

  const allocation = latest?.breakdown?.by_asset
    ? deriveAllocationSlices(latest.breakdown.by_asset, data.assets, Number(latest.total_usd ?? 0)).map(
        (n) => ({ group: n.key, value_usd: Number(n.valueUsd.toFixed(2)), pct: Number(n.percentage.toFixed(2)) }),
      )
    : []

  return {
    as_of: homeDayIso(),
    total_value_usd: money(pnl.totalCurrentValueUsd),
    total_value_try: usdTry ? money(pnl.totalCurrentValueUsd.times(usdTry)) : null,
    usd_try: usdTry,
    net_invested_usd: money(pnl.totalInvestedUsd),
    total_pnl_usd: money(totalPnlUsd),
    unrealized_pnl_usd: money(pnl.totalUnrealizedPnlUsd),
    realized_pnl_usd: money(pnl.totalRealizedPnlUsd),
    income_usd: money(pnl.totalIncomeUsd),
    allocation,
    allocation_as_of: latest?.snapshot_date ?? null,
    period: period ? periodPnl(data, snaps, pnl.totalCurrentValueUsd.toNumber(), period) : undefined,
  }
}

function periodPnl(
  data: PortfolioData,
  snaps: Snapshot[],
  liveValueUsd: number,
  { from, to }: { from: string; to?: string },
) {
  const today = homeDayIso()
  const end = !to || to >= today ? today : to
  const start = [...snaps].reverse().find((s) => s.snapshot_date < from)
  if (!start) {
    return { from, to: end, pnl_usd: null, note: `No daily snapshot before ${from}` }
  }
  const endSnap =
    end === today
      ? ({ snapshot_date: today, total_usd: liveValueUsd } as unknown as Snapshot)
      : [...snaps].reverse().find((s) => s.snapshot_date <= end)
  if (!endSnap) return { from, to: end, pnl_usd: null, note: `No daily snapshot on or before ${end}` }

  const [a, b] = computePnLTimeSeries([start, endSnap], data.transactions, data.rates)
  return {
    from,
    to: end,
    start_value_usd: Number(a.totalUsd.toFixed(2)),
    end_value_usd: Number(b.totalUsd.toFixed(2)),
    net_deposits_usd: Number((b.investedUsd - a.investedUsd).toFixed(2)),
    pnl_usd: Number((b.pnlUsd - a.pnlUsd).toFixed(2)),
  }
}
