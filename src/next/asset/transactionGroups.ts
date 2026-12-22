import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { Transaction, TransactionType } from "@/types/database"

/** Types that take money out of the reader's pocket; the rest bring it in. */
const PAID_TYPES = new Set<TransactionType>([
  TRANSACTION_TYPES.BUY,
  TRANSACTION_TYPES.TRANSFER_OUT,
  TRANSACTION_TYPES.FEE,
  TRANSACTION_TYPES.TAX,
])

export const isPaid = (type: TransactionType) => PAID_TYPES.has(type)

/** Transactions per place: places held now first (in the given order), then
 *  past ones by their latest transaction. Rows keep their order. */
export function groupByPlace<T extends Pick<Transaction, "platform_id">>(
  rows: readonly T[],
  heldPlaceIds: readonly string[],
): { placeId: string; rows: T[] }[] {
  const groups = new Map<string, T[]>(heldPlaceIds.map((id) => [id, []]))
  for (const row of rows) {
    const group = groups.get(row.platform_id)
    if (group) group.push(row)
    else groups.set(row.platform_id, [row])
  }
  return [...groups]
    .filter(([, group]) => group.length > 0)
    .map(([placeId, group]) => ({ placeId, rows: group }))
}

/** Both ends of a move between places, or null for anything else. The other
 *  leg may sit outside the current owner view, so it is looked up in `all`. */
export function transferRoute<
  T extends Pick<Transaction, "id" | "type" | "linked_tx_id" | "platform_id">,
>(tx: T, all: readonly T[]): { from: string; to: string } | null {
  if (tx.type === TRANSACTION_TYPES.TRANSFER_OUT) {
    const arrival = all.find(
      (t) => t.type === TRANSACTION_TYPES.TRANSFER_IN && t.linked_tx_id === tx.id,
    )
    return arrival ? { from: tx.platform_id, to: arrival.platform_id } : null
  }
  if (tx.type === TRANSACTION_TYPES.TRANSFER_IN && tx.linked_tx_id) {
    const departure = all.find((t) => t.id === tx.linked_tx_id)
    return departure ? { from: departure.platform_id, to: tx.platform_id } : null
  }
  return null
}
