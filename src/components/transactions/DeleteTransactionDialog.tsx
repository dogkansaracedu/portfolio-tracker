import { useState } from "react"
import { toast } from "sonner"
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
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTransactionMutations } from "@/hooks/useTransactions"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import type { Transaction } from "@/types/database"
import { formatTxDate, formatTxQuantity, isTransferPair } from "./transactionRowModel"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"

/** Delete confirmation for one transaction; linked legs go with it. */
export function DeleteTransactionDialog({
  tx,
  linkedChild = null,
  open,
  onOpenChange,
  onDeleted,
}: {
  tx: TransactionWithDetails
  linkedChild?: Pick<Transaction, "type" | "platform_id"> | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted?: () => void
}) {
  const { quantityLocale } = useDisplayCurrency()
  const { removeTransaction } = useTransactionMutations()
  const { labelById } = usePlatformLabels()
  const [deleting, setDeleting] = useState(false)

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      await removeTransaction(tx.id, tx.asset_id, tx.platform_id)
      toast.success("Transaction deleted")
      onOpenChange(false)
      onDeleted?.()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete transaction",
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete transaction?</AlertDialogTitle>
          <AlertDialogDescription>
            {isTransferPair(tx, linkedChild)
              ? `This permanently removes the transfer of ${formatTxQuantity(tx.amount, quantityLocale)} ` +
                `${tx.assets?.ticker ?? ""} from ${labelById(tx.platform_id)} ` +
                `to ${labelById(linkedChild?.platform_id)} on ` +
                `${formatTxDate(tx.date)} — both the outgoing and incoming ` +
                `rows. Holdings will be recalculated. This cannot be undone.`
              : `This permanently removes the ${tx.type} of ${formatTxQuantity(tx.amount, quantityLocale)} ` +
                `${tx.assets?.ticker ?? ""} on ${formatTxDate(tx.date)}. ` +
                `Holdings will be recalculated. This cannot be undone.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
              variant="destructive"
            onClick={(e) => {
              e.preventDefault()
              confirmDelete()
            }}
            disabled={deleting}
          >
            {deleting ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
