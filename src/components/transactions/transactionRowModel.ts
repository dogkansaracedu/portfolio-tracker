import {
  CASH_LEG_TYPES,
  TRANSACTION_TYPES,
  TRANSFER_PAIR_FILTER_TYPE,
  type TransactionFilterType,
} from "@/lib/constants/transaction-types"
import { DISPLAY_LOCALE } from "@/lib/constants/app"
import type { TransactionWithDetails } from "@/lib/queries/transactions"

/** Fold linked transfer pairs for display: drop a transfer_in whose
 *  transfer_out parent is visible in the same list — the parent renders as the
 *  combined "source → destination" row. A transfer_in whose parent is NOT in
 *  the list (lone deposit, or the filter matched only the destination side)
 *  stays as its own row. */
export function collapseLinkedTransferIns<
  T extends Pick<TransactionWithDetails, "id" | "type" | "linked_tx_id">,
>(rows: T[]): T[] {
  const visibleIds = new Set(rows.map((tx) => tx.id))
  return rows.filter(
    (tx) =>
      !(
        tx.type === TRANSACTION_TYPES.TRANSFER_IN &&
        tx.linked_tx_id &&
        visibleIds.has(tx.linked_tx_id)
      ),
  )
}

/** A linked transfer pair (transfer_out parent + its transfer_in child) renders
 *  as one combined row: neutral quantity, "Transfer" badge, source → destination
 *  in the platform slot, and a delete that names both sides. */
export function isTransferPair(
  tx: Pick<TransactionWithDetails, "type">,
  linkedChild: Pick<TransactionWithDetails, "type"> | null,
): boolean {
  return (
    tx.type === TRANSACTION_TYPES.TRANSFER_OUT &&
    linkedChild?.type === TRANSACTION_TYPES.TRANSFER_IN
  )
}

export function dropCashLegs<T extends Pick<TransactionWithDetails, "type">>(
  rows: T[],
): T[] {
  return rows.filter((tx) => !CASH_LEG_TYPES.has(tx.type))
}

/** Display-only: drop `interest` rows unless the user asked to see them —
 *  either via the "Show interest" toggle or by picking the Interest type chip
 *  (the explicit filter wins). Returns how many rows were hidden so the toggle
 *  can say so. Never feed the result into P&L, income or balances. */
export function hideInterestRows<T extends Pick<TransactionWithDetails, "type">>(
  rows: T[],
  showInterest: boolean,
  types?: readonly TransactionFilterType[],
): { rows: T[]; hiddenCount: number } {
  if (showInterest || types?.includes(TRANSACTION_TYPES.INTEREST)) {
    return { rows, hiddenCount: 0 }
  }
  const visible = rows.filter((tx) => tx.type !== TRANSACTION_TYPES.INTEREST)
  return { rows: visible, hiddenCount: rows.length - visible.length }
}

/** Quantity as the log rows render it (grouped, up to 8 decimals). */
export function formatTxQuantity(amount: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 8 }).format(amount)
}

export function formatTxDate(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleDateString(DISPLAY_LOCALE, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

/** Ids of the `transfer_out` rows that own a linked `transfer_in` child — i.e.
 *  the parents of internal transfer pairs. Only the child carries the link, so
 *  "is this an internal transfer?" can only be answered by looking at the other
 *  side; derive the set once from the **full** history so the answer never
 *  depends on which rows the current date/asset/platform filters fetched. */
export function transferPairParentIds<
  T extends Pick<TransactionWithDetails, "type" | "linked_tx_id">,
>(allTransactions: T[]): Set<string> {
  const ids = new Set<string>()
  for (const tx of allTransactions) {
    if (tx.type === TRANSACTION_TYPES.TRANSFER_IN && tx.linked_tx_id) {
      ids.add(tx.linked_tx_id)
    }
  }
  return ids
}

/** Does a row match one type filter chip? Matching is on the **derived** type,
 *  not the stored enum: an internal transfer pair is its own thing, so
 *  - Transfer   → either side of a linked pair (both sides so a destination-only
 *                 filter still surfaces it; when both are visible the collapse
 *                 folds them into the one combined row),
 *  - Withdrawal → a lone `transfer_out` (no linked `transfer_in` child),
 *  - Deposit    → a lone `transfer_in` (not the child of a pair).
 *  Every other chip is a plain stored-type match. */
export function matchesFilterType<
  T extends Pick<TransactionWithDetails, "id" | "type" | "linked_tx_id">,
>(tx: T, filterType: TransactionFilterType, pairParentIds: Set<string>): boolean {
  switch (filterType) {
    case TRANSFER_PAIR_FILTER_TYPE:
      return (
        (tx.type === TRANSACTION_TYPES.TRANSFER_OUT && pairParentIds.has(tx.id)) ||
        (tx.type === TRANSACTION_TYPES.TRANSFER_IN && tx.linked_tx_id != null)
      )
    case TRANSACTION_TYPES.TRANSFER_OUT:
      return tx.type === TRANSACTION_TYPES.TRANSFER_OUT && !pairParentIds.has(tx.id)
    case TRANSACTION_TYPES.TRANSFER_IN:
      return tx.type === TRANSACTION_TYPES.TRANSFER_IN && tx.linked_tx_id == null
    default:
      return tx.type === filterType
  }
}

/** Multi-select variant: a row matches when any active chip matches it. */
export function matchesAnyFilterType<
  T extends Pick<TransactionWithDetails, "id" | "type" | "linked_tx_id">,
>(
  tx: T,
  filterTypes: TransactionFilterType[],
  pairParentIds: Set<string>,
): boolean {
  return filterTypes.some((type) => matchesFilterType(tx, type, pairParentIds))
}
