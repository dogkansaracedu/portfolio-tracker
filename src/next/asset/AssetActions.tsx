import { useTransactionModal } from "@/contexts/TransactionContext"
import { ADD_TRANSACTION_LABEL, TRANSACTION_TYPE_DISPLAY } from "@/lib/constants/transaction-types"
import type { Asset } from "@/types/database"
import { useAddSheet } from "@/next/add/AddSheetContext"
import { cn } from "@/lib/utils"

/** The bar that stands in for the tabs; on a laptop, the head of the side
 *  column. Cash is not bought or sold: it offers
 *  the full form instead. */
export function AssetActions({ asset, held }: { asset: Asset; held: boolean }) {
  const openAdd = useAddSheet()
  const { openTransactionModal } = useTransactionModal()
  return (
    <div className="sticky bottom-0 z-10 mt-auto flex gap-2.5 border-t border-(--nx-line) bg-background px-5 pt-3 pb-safe-3 lg:top-18 lg:bottom-auto lg:mt-0 lg:border-0 lg:pt-1 lg:pb-3">
      {asset.is_currency ? (
        <Action onClick={() => openTransactionModal({ assetId: asset.id })}>
          {ADD_TRANSACTION_LABEL}
        </Action>
      ) : (
        <>
          {held && (
            <Action soft onClick={() => openAdd({ assetId: asset.id, side: "sell" })}>
              {TRANSACTION_TYPE_DISPLAY.sell.label}
            </Action>
          )}
          <Action onClick={() => openAdd({ assetId: asset.id, side: "buy" })}>
            {TRANSACTION_TYPE_DISPLAY.buy.label}
          </Action>
        </>
      )}
    </div>
  )
}

function Action({ soft = false, onClick, children }: {
  soft?: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-13 flex-1 rounded-[14px] text-[17px] font-semibold lg:h-11 lg:rounded-xl lg:text-base",
        soft ? "bg-(--nx-soft) lg:hover:bg-(--nx-line)" : "bg-foreground text-background",
      )}
    >
      {children}
    </button>
  )
}
