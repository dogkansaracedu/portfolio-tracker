import { bn } from "@/lib/config"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { HoldingBalance } from "@/lib/negative-balance"
import type { Transaction } from "@/types/database"

export type Side = "buy" | "sell"

type Trade = Pick<Transaction, "type" | "date" | "created_at" | "asset_id" | "platform_id">

const isTrade = (t: Trade) =>
  t.type === TRANSACTION_TYPES.BUY || t.type === TRANSACTION_TYPES.SELL

/** Latest first: by day, then by when it was entered. */
const byLatest = (a: Trade, b: Trade) =>
  b.date.slice(0, 10).localeCompare(a.date.slice(0, 10)) ||
  b.created_at.localeCompare(a.created_at)

/** Buys and sells, latest first. */
export const latestTrades = <T extends Trade>(transactions: T[]): T[] =>
  transactions.filter(isTrade).sort(byLatest)

/** Recently traded assets first; the rest keep their order. */
export function recentFirst<A extends { id: string }>(assets: A[], trades: Trade[]): A[] {
  const rank = new Map<string, number>()
  trades.forEach((t, i) => {
    if (!rank.has(t.asset_id)) rank.set(t.asset_id, i)
  })
  const rankOf = (a: A) => rank.get(a.id) ?? trades.length
  return [...assets].sort((a, b) => rankOf(a) - rankOf(b))
}

/** Where a trade starts out: where the asset was last traded, then where most
 *  of it is held. A sell only looks at places that hold some. */
export function defaultPlace(args: {
  assetId: string
  side: Side
  trades: Trade[]
  holdings: HoldingBalance[]
  placeIds: string[]
}): string {
  const { assetId, side, trades, holdings, placeIds } = args
  const held = holdings
    .filter(
      (h) =>
        h.asset_id === assetId && placeIds.includes(h.platform_id) && bn(h.balance).gt(0),
    )
    .sort((a, b) => bn(b.balance).comparedTo(bn(a.balance)) ?? 0)
    .map((h) => h.platform_id)
  const allowed = side === TRANSACTION_TYPES.SELL && held.length > 0 ? held : placeIds
  const last = trades.find(
    (t) => t.asset_id === assetId && allowed.includes(t.platform_id),
  )
  return last?.platform_id ?? held[0] ?? (placeIds.length === 1 ? placeIds[0] : "")
}
