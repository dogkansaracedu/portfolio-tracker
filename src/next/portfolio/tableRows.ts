import type { AssetGroup, EnrichedAsset, GroupBy } from "@/hooks/usePortfolio"
import { bn, BN_ZERO } from "@/lib/config"
import { dailyReturnPct } from "@/lib/pnl/daily"
import { rowFigures } from "@/lib/portfolio/row-figures"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { groupRows, type RowGroup } from "@/next/portfolio/groupRows"

export type SortKey =
  | "asset" | "quantity" | "price" | "cost" | "value" | "share" | "today" | "gain"

export interface Sort {
  key: SortKey
  desc: boolean
}

export const DEFAULT_SORT: Sort = { key: "value", desc: true }

/** The same header again turns the order round; a new one starts with the
 *  largest, names with A. */
export const nextSort = (sort: Sort, key: SortKey): Sort =>
  sort.key === key ? { key, desc: !sort.desc } : { key, desc: key !== "asset" }

/** The unit cost as the column shows it. One written in lira is compared at
 *  today's rate: at the rates it was paid at, ₺100 could come above ₺120. */
function unitCostUsd(a: EnrichedAsset): number {
  if (a.totalBalance <= 0) return 0
  const inLira = a.category !== "fiat" && a.nativeCurrency === "TRY" && a.paidCostNative !== null
  const cost = inLira && a.currentPriceTry > 0
    ? bn(a.paidCostNative!).times(a.currentPriceUsd).div(a.currentPriceTry)
    : bn(a.paidCostUsd)
  return cost.div(a.totalBalance).toNumber()
}

/** Amounts in USD, whatever they are shown in. */
const SORT_BY: Record<Exclude<SortKey, "asset">, (a: EnrichedAsset) => number> = {
  quantity: (a) => a.totalBalance,
  price: (a) => a.currentPriceUsd,
  cost: unitCostUsd,
  value: (a) => a.currentValueUsd,
  share: (a) => a.allocationPct,
  today: (a) => a.dailyReturnUsd,
  gain: (a) => rowFigures(a, "total", true, "USD").netUsd,
}

/** Sorted by value the rows stay in their classes; by anything else they are
 *  one list, without a label. Places always stay: without its place, a row of
 *  an asset held in two would not say which part it is. */
export function tableGroups(
  groups: AssetGroup[],
  query: string,
  { key, desc }: Sort,
  by: GroupBy,
): (Omit<RowGroup, "label"> & { label?: string })[] {
  const grouped = groupRows(groups, query, by)
  if (key === "value") {
    return desc
      ? grouped
      : grouped.map((g) => ({ ...g, rows: g.rows.toReversed() })).toReversed()
  }
  const compare = key === "asset"
    ? (a: EnrichedAsset, b: EnrichedAsset) => tickerLabel(a.ticker).localeCompare(tickerLabel(b.ticker))
    : (a: EnrichedAsset, b: EnrichedAsset) => SORT_BY[key](a) - SORT_BY[key](b)
  const sorted = (rows: EnrichedAsset[]) =>
    rows.toSorted((a, b) => (desc ? compare(b, a) : compare(a, b)))
  if (by === "platform") return grouped.map((g) => ({ ...g, rows: sorted(g.rows) }))
  const rows = sorted(grouped.flatMap((g) => g.rows))
  return rows.length > 0 ? [{ key: "all", rows }] : []
}

/** The columns that add up, over any rows. A percent is the summed amount over
 *  the summed base of the same rows, null without one. */
export function sumRows(rows: EnrichedAsset[]) {
  const sum = (of: (a: EnrichedAsset) => number) =>
    rows.reduce((total, a) => total.plus(bn(of(a))), BN_ZERO).toNumber()
  const pct = (usd: number, base: number) =>
    dailyReturnPct(bn(usd), bn(base))?.toNumber() ?? null
  const todayUsd = sum(SORT_BY.today)
  const gainUsd = sum(SORT_BY.gain)
  return {
    valueUsd: sum(SORT_BY.value),
    sharePct: sum(SORT_BY.share),
    todayUsd,
    todayPct: pct(todayUsd, sum((a) => a.dailyDenomUsd)),
    gainUsd,
    gainPct: pct(gainUsd, sum((a) => a.paidCostUsd)),
  }
}
