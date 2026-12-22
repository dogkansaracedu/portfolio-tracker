import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useTransactionRowDisplay } from "@/hooks/useTransactionRowDisplay"
import { TRANSACTION_TYPE_DISPLAY, TRANSFER_PAIR_DISPLAY } from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { signedTotal } from "@/next/activity/activityModel"
import { formatPrice, MISSING } from "@/next/lib/format"
import { formatQuantity } from "@/next/lib/formatQuantity"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"

/** What one transaction shows, as a phone row or a table row. */
export function useActivityRow(tx: TransactionWithDetails, child: TransactionWithDetails | null) {
  const { currency } = useDisplayCurrency()
  const { openTransactionModal } = useTransactionModal()
  const { native, hide } = useNextMoney()
  const { route, labelById, display } = useTransactionRowDisplay({
    transaction: tx,
    linkedChild: child,
    currency,
  })
  const { nativeCurrency } = display
  const total = signedTotal(tx)
  const cash = tx.assets.category === "fiat"

  return {
    ticker: tickerLabel(tx.assets.ticker),
    type: route ? TRANSFER_PAIR_DISPLAY.label : TRANSACTION_TYPE_DISPLAY[tx.type].label,
    /** Between two places of the owner: neither in nor out. */
    moved: route !== null,
    place: route
      ? `${labelById(route.sourcePlatformId)} → ${labelById(route.destinationPlatformId)}`
      : labelById(tx.platform_id),
    cash,
    /** Counted in its own currency: quantity and price only repeat the total. */
    plainCash: tx.assets.ticker === nativeCurrency,
    quantity: hide(formatQuantity(Number(tx.amount), tx.assets.category)),
    price: hide(formatPrice(Number(tx.unit_price), nativeCurrency)),
    total: route
      ? cash ? native(Math.abs(total), nativeCurrency) : MISSING
      : total === 0 ? MISSING : native(total, nativeCurrency, true),
    edit: () => openTransactionModal({ edit: tx }),
  }
}
