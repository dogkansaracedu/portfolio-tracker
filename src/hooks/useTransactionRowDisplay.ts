import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { TRANSACTION_TYPES } from "@/lib/constants/transaction-types"
import {
  deriveTransactionDisplay,
  isTransferPair,
  type TransactionRowProps,
} from "@/components/transactions/transactionRowModel"

/** Source → destination platform ids of a row that renders as a transfer. */
export interface TransferRouteIds {
  sourcePlatformId: string
  destinationPlatformId: string
}

/**
 * The display model both layouts render from: whether this row is a folded
 * transfer pair, the figures derived for it, and its platform readout. The
 * rates come from the shared transaction store, so neither layout fetches its
 * own.
 *
 * Owner views: a transfer whose other leg sits on another owner's platform
 * still shows that leg, labelled with its owner ("Exchange X · B"). The
 * sender's row folds the pair as usual; the receiver's lone incoming leg
 * (its outgoing parent is out of scope) gets the same source → destination
 * route, looked up in the full history.
 */
export function useTransactionRowDisplay({
  transaction,
  linkedChild,
  currency,
  realized,
}: TransactionRowProps) {
  const { rates, transactions: allTransactions } = useTransactionData()
  const { isHane, platformIds } = useOwnerScope()
  const { labelById, platformById } = usePlatformLabels()
  const transferPair = isTransferPair(transaction, linkedChild ?? null)

  let route: TransferRouteIds | null = null
  if (transferPair && linkedChild) {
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

  return {
    transferPair,
    route,
    labelById,
    platformById,
    display: deriveTransactionDisplay(
      transaction,
      currency,
      realized ?? null,
      rates,
      { transferPair },
    ),
  }
}
