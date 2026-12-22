import { useState } from "react"
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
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
import { AssetIcon } from "@/components/common/AssetIcon"
import { PlatformDot } from "@/components/common/PlatformDot"
import { formatCurrency } from "@/lib/prices"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useTransactionMutations } from "@/hooks/useTransactions"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import { REALIZED_LABEL } from "@/lib/constants/returns"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import type { Transaction } from "@/types/database"
import {
  formatTxDate,
  formatTxQuantity,
  isTransferPair,
  type TransactionDisplay,
} from "./transactionRowModel"
import { formatSettlementAmount } from "@/components/transactions/settlementAmount"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import type { TransferRouteIds } from "@/hooks/useTransactionRowDisplay"

// Source → destination platform readout for a transfer row. Wraps on narrow
// cells; each platform keeps its dot + label together. Labels follow the owner
// view, and a leg on another owner's platform keeps its owner marker.
export function TransferRoute({
  sourcePlatformId,
  destinationPlatformId,
}: TransferRouteIds) {
  const { labelById, platformById } = usePlatformLabels()
  const leg = (id: string) => {
    const platform = platformById(id)
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        {platform && <PlatformDot color={platform.color} />}
        <span className="truncate text-sm">{labelById(id)}</span>
      </span>
    )
  }
  // min-w-0 + per-name truncate: the route must never win the space fight
  // against the asset ticker sitting beside it in the mobile card.
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
      {leg(sourcePlatformId)}
      <span className="text-muted-foreground">→</span>
      {leg(destinationPlatformId)}
    </div>
  )
}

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

// Dropdown (edit/delete) + delete confirmation dialog. Owns its own local state
// so it can be dropped into either the desktop table row or the mobile card.
export function TransactionRowActions({
  tx,
  linkedChild = null,
}: {
  tx: TransactionWithDetails
  linkedChild?: TransactionWithDetails | null
}) {
  const { openTransactionModal } = useTransactionModal()
  const [deleteOpen, setDeleteOpen] = useState(false)

  const handleEdit = () => openTransactionModal({ edit: tx })

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon-sm">
              <MoreHorizontal className="size-4" />
              <span className="sr-only">Actions</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={handleEdit}>
            <Pencil className="size-4" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DeleteTransactionDialog
        tx={tx}
        linkedChild={linkedChild}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
      />
    </>
  )
}

// Asset icon + ticker, with the linked-child funding line or the "external cash"
// hint underneath. Identical in the table and the card.
export function TransactionAssetLabel({
  tx,
  linkedChild,
}: {
  tx: TransactionWithDetails
  linkedChild: TransactionWithDetails | null
}) {
  const { labelById } = usePlatformLabels()
  return (
    <div className="flex min-w-0 items-center gap-2">
      {tx.assets && <AssetIcon asset={tx.assets} size="sm" />}
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">
          {tx.assets?.ticker ?? "Unknown"}
        </span>
        {linkedChild && linkedChild.type !== TRANSACTION_TYPES.TRANSFER_IN && (
          // Cash-leg subtitle only — a transfer pair's direction lives in the
          // platform column (source → destination), not here.
          <span className="truncate text-xs italic text-muted-foreground">
            {(() => {
              // The leg's amount is in units of the asset it sits on — the
              // price-currency fiat row, or a settlement stablecoin (USDT).
              const unit = linkedChild.assets?.ticker ?? linkedChild.price_currency
              const amount = formatSettlementAmount(
                Number(linkedChild.amount),
                unit,
              )
              const platform = labelById(linkedChild.platform_id, "platform")
              return linkedChild.type === TRANSACTION_TYPES.CASH_CREDIT
                ? `${amount} ${unit} → ${platform}`
                : `-${amount} ${unit} from ${platform}`
            })()}
          </span>
        )}
        {tx.type === TRANSACTION_TYPES.BUY && !linkedChild && (
          <span className="text-xs italic text-muted-foreground">
            external cash
          </span>
        )}
      </div>
    </div>
  )
}

// Realized P&L sub-line shown under the Total. Renders nothing unless this is a
// sell with realized P&L. Color/sign follow the USD figure (see model).
export function RealizedPnLLine({ display }: { display: TransactionDisplay }) {
  if (!display.showRealized) return null
  const {
    realizedColor,
    nativeIsUsd,
    usdSign,
    realizedUsdAbs,
    realizedPct,
    nativeSign,
    realizedNativeAbs,
    nativeCurrency,
  } = display
  return (
    <div className={`mt-0.5 text-xs font-normal ${realizedColor}`}>
      {nativeIsUsd ? (
        <span>
          {usdSign}
          {formatCurrency(realizedUsdAbs, "USD")}
          {realizedPct && ` (${realizedPct})`}
          <span className="ml-1 text-muted-foreground">{REALIZED_LABEL}</span>
        </span>
      ) : (
        <>
          <div>
            {nativeSign}
            {formatCurrency(realizedNativeAbs, nativeCurrency)}
            <span className="ml-1 text-muted-foreground">{REALIZED_LABEL}</span>
          </div>
          <div className="text-muted-foreground">
            ~{usdSign}
            {formatCurrency(realizedUsdAbs, "USD")}
            {realizedPct && ` (${realizedPct})`}
          </div>
        </>
      )}
    </div>
  )
}
