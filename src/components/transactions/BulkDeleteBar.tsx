import { useLayoutEffect, useRef, useState } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogAction,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog"
import { useTransactionMutations } from "@/hooks/useTransactions"
import {
  CLEAR_SELECTION_LABEL,
  SELECT_ALL_VISIBLE_LABEL,
} from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import {
  bulkDeleteActionLabel,
  bulkDeleteDescription,
  bulkDeleteTitle,
  linkedRowsRemovedWith,
} from "./bulkSelection"

interface Props {
  selected: ReadonlySet<string>
  allState: "all" | "some" | "none"
  onSelectAll: (on: boolean) => void
  onClear: () => void
  childMap: ReadonlyMap<string, TransactionWithDetails>
}

// Shown only while rows are selected. Sticks to the top of the scrolling
// content so "Delete N" stays in reach on a long list; it also carries the
// select-all box, which the card list (no header row) has nowhere else.
export function BulkDeleteBar({
  selected,
  allState,
  onSelectAll,
  onClear,
  childMap,
}: Props) {
  const { removeTransactions } = useTransactionMutations()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const count = selected.size
  const visible = count > 0
  const barRef = useRef<HTMLDivElement>(null)

  // The bar enters the flow above the list when the first row is ticked (and
  // leaves it when the last is unticked); scroll the page by its height in the
  // same frame so the list stays put under the finger instead of jumping.
  // The list wrapper opts out of browser scroll anchoring so Chrome doesn't
  // compensate a second time; Safari has none to begin with.
  const shiftRef = useRef(0)
  useLayoutEffect(() => {
    const bar = barRef.current
    if (visible && bar) {
      const style = getComputedStyle(bar)
      shiftRef.current =
        bar.offsetHeight +
        parseFloat(style.marginTop) +
        parseFloat(style.marginBottom)
      bar.closest("main")?.scrollBy({ top: shiftRef.current })
    } else if (!visible && shiftRef.current) {
      document.querySelector("main")?.scrollBy({ top: -shiftRef.current })
      shiftRef.current = 0
    }
  }, [visible])

  if (!visible) return null

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await removeTransactions([...selected])
      toast.success(
        `${count} ${count === 1 ? "transaction" : "transactions"} deleted`,
      )
      setConfirmOpen(false)
      onClear()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete transactions",
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div
        ref={barRef}
        className="sticky top-0 z-10 flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5 shadow-xs"
      >
        <Checkbox
          checked={allState === "all"}
          indeterminate={allState === "some"}
          onCheckedChange={(on) => onSelectAll(on)}
          aria-label={SELECT_ALL_VISIBLE_LABEL}
        />
        <span className="text-sm font-medium tabular-nums">
          {count} selected
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={onClear}>
            {CLEAR_SELECTION_LABEL}
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 className="size-4" />
            {bulkDeleteActionLabel(count)}
          </Button>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{bulkDeleteTitle(count)}</AlertDialogTitle>
            <AlertDialogDescription>
              {bulkDeleteDescription(
                count,
                linkedRowsRemovedWith(selected, childMap),
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                confirmDelete()
              }}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : bulkDeleteActionLabel(count)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
