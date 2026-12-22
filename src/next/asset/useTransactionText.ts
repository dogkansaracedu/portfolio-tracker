import { formatTxQuantity } from "@/components/transactions/transactionRowModel"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { useRealizedPnL } from "@/hooks/useRealizedPnL"
import { DEFAULT_CURRENCY, isFiatCurrency } from "@/lib/constants/currencies"
import { TRANSACTION_TYPE_DISPLAY, TRANSFER_PAIR_DISPLAY } from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { isPaid, transferRoute } from "@/next/asset/transactionGroups"
import { formatPrice, MISSING } from "@/next/lib/format"
import { saleGain } from "@/next/lib/saleGain"
import { useNextMoney } from "@/next/lib/useNextMoney"

/** How a transaction is written, in a phone's row and in a laptop's table. */
export function useTransactionText() {
  const { transactions: all } = useTransactionData()
  const { labelById } = usePlatformLabels()
  const realizedOf = useRealizedPnL()
  const { native, gain, hide, quantityLocale } = useNextMoney()

  return (tx: TransactionWithDetails) => {
    const move = transferRoute(tx, all)
    const currency = isFiatCurrency(tx.price_currency) ? tx.price_currency : DEFAULT_CURRENCY
    return {
      type: (move ? TRANSFER_PAIR_DISPLAY : TRANSACTION_TYPE_DISPLAY[tx.type]).label,
      quantity: hide(formatTxQuantity(tx.amount, quantityLocale)),
      price: move || tx.unit_price <= 0 ? MISSING : hide(formatPrice(tx.unit_price, currency)),
      total: native(isPaid(tx.type) ? -tx.total_cost : tx.total_cost, currency, true),
      sale: saleGain(tx.type, realizedOf.get(tx.id), gain),
      place: labelById(tx.platform_id),
      /** Both ends of a move between places; null for anything else. */
      route: move && `${labelById(move.from)} → ${labelById(move.to)}`,
    }
  }
}
