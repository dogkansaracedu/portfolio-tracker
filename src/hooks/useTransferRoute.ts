import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import { isTransferPair } from "@/components/transactions/transactionRowModel"

/** Source → destination platform ids of a row that renders as a transfer. */
export interface TransferRouteIds {
  sourcePlatformId: string
  destinationPlatformId: string
}

/**
 * Whether a row is a move between two platforms, and which.
 *
 * Owner views: a transfer whose other leg sits on another owner's platform
 * still shows that leg, labelled with its owner ("Exchange X · B"). The
 * sender's row folds the pair as usual; the receiver's lone incoming leg
 * (its outgoing parent is out of scope) gets the same source → destination
 * route, looked up in the full history.
 */
export function useTransferRoute(
  transaction: TransactionWithDetails,
  linkedChild: TransactionWithDetails | null,
) {
  const { transactions: allTransactions } = useTransactionData()
  const { isHane, platformIds } = useOwnerScope()
  const { labelById } = usePlatformLabels()

  let route: TransferRouteIds | null = null
  if (linkedChild && isTransferPair(transaction, linkedChild)) {
    route = {
      sourcePlatformId: transaction.platform_id,
      destinationPlatformId: linkedChild.platform_id,
    }
  } else if (
    !isHane &&
    transaction.type === TRANSACTION_TYPES.TRANSFER_IN &&
    transaction.linked_tx_id
  ) {
    const parent = allTransactions.find((t) => t.id === transaction.linked_tx_id)
    if (parent && !platformIds.has(parent.platform_id)) {
      route = {
        sourcePlatformId: parent.platform_id,
        destinationPlatformId: transaction.platform_id,
      }
    }
  }
  return { route, labelById }
}
