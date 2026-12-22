import { useTransactionModal } from "@/contexts/TransactionContext"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"

/** Opens the edit form. A move between places is always edited from its
 *  outgoing side, which carries the other along: saving the incoming one alone
 *  would leave the two with different amounts. An owner's view may list only
 *  the incoming side. */
export function useEditTransaction() {
  const { openTransactionModal } = useTransactionModal()
  const { transactions } = useTransactionData()
  return (tx: TransactionWithDetails) => {
    const departure = tx.type === TRANSACTION_TYPES.TRANSFER_IN && tx.linked_tx_id
      ? transactions.find((t) => t.id === tx.linked_tx_id)
      : undefined
    openTransactionModal({ edit: departure ? { ...tx, ...departure } : tx })
  }
}
