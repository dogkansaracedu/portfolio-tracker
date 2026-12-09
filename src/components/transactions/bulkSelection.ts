import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { TransactionType } from "@/types/database"

/**
 * Pure helpers for the Transactions page multi-select + bulk delete.
 * Selection is always a subset of the rows currently shown: anything a filter
 * hides drops out, so "Delete N" never reaches a row the user can't see.
 */

/** Keep only ids still in the visible list. Returns the same set when nothing
 *  dropped, so a state setter can bail out of a re-render. */
export function pruneSelection(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
): ReadonlySet<string> {
  const visible = new Set(visibleIds)
  let dropped = false
  const next = new Set<string>()
  for (const id of selected) {
    if (visible.has(id)) next.add(id)
    else dropped = true
  }
  return dropped ? next : selected
}

/** Header / bar checkbox state over the visible list. */
export function selectAllState(
  selected: ReadonlySet<string>,
  visibleIds: readonly string[],
): "all" | "some" | "none" {
  if (selected.size === 0 || visibleIds.length === 0) return "none"
  return visibleIds.every((id) => selected.has(id)) ? "all" : "some"
}

/** Toggle one id in or out of the selection (new set, never mutates). */
export function toggleSelected(
  selected: ReadonlySet<string>,
  id: string,
  on: boolean,
): Set<string> {
  const next = new Set(selected)
  if (on) next.add(id)
  else next.delete(id)
  return next
}

/** The linked rows that go with the selected ones: each selected row's linked
 *  child (cash leg, or a transfer pair's destination side) that is not itself
 *  selected. Mirrors the single delete — a parent takes its child with it; a
 *  child selected on its own removes only itself. */
export function linkedRowsRemovedWith(
  selected: ReadonlySet<string>,
  childMap: ReadonlyMap<string, { id: string; type: TransactionType }>,
): { cashLegs: number; transferSides: number } {
  let cashLegs = 0
  let transferSides = 0
  for (const id of selected) {
    const child = childMap.get(id)
    if (!child || selected.has(child.id)) continue
    if (child.type === TRANSACTION_TYPES.TRANSFER_IN) transferSides++
    else cashLegs++
  }
  return { cashLegs, transferSides }
}

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

/** "Delete 3" — the bar's action and the dialog's confirm button. */
export function bulkDeleteActionLabel(count: number): string {
  return `Delete ${count}`
}

export function bulkDeleteTitle(count: number): string {
  return `Delete ${plural(count, "transaction", "transactions")}?`
}

/** The confirmation body: how many rows go, including linked ones. */
export function bulkDeleteDescription(
  count: number,
  linked: { cashLegs: number; transferSides: number },
): string {
  const extras = [
    linked.cashLegs > 0 &&
      plural(linked.cashLegs, "linked cash leg", "linked cash legs"),
    linked.transferSides > 0 &&
      plural(
        linked.transferSides,
        "incoming side of a transfer",
        "incoming sides of transfers",
      ),
  ].filter(Boolean)
  const withLinked =
    extras.length > 0 ? `, together with ${extras.join(" and ")}` : ""
  return (
    `This permanently removes ${plural(count, "selected transaction", "selected transactions")}` +
    `${withLinked}. Holdings will be recalculated. This cannot be undone.`
  )
}
