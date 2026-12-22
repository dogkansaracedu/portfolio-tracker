import { useMemo } from "react"
import {
  formatTxDate,
  formatTxQuantity,
} from "@/components/transactions/transactionRowModel"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { useTransactionLog } from "@/hooks/useTransactionLog"
import { DEFAULT_CURRENCY, isFiatCurrency } from "@/lib/constants/currencies"
import {
  SHOW_INTEREST_LABEL,
  TRANSACTION_TYPE_DISPLAY,
  TRANSFER_PAIR_DISPLAY,
} from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import type { Asset } from "@/types/database"
import { groupByPlace, isPaid, transferRoute } from "@/next/asset/transactionGroups"
import { GroupLabel, Row } from "@/next/components/Row"
import { LoadError } from "@/next/components/Screen"
import { useNextMoney } from "@/next/lib/useNextMoney"

/** The asset's transactions under the place they happened at. Tapping one
 *  opens the edit form. */
export function AssetTransactions({ asset, heldPlaceIds }: {
  asset: Asset
  heldPlaceIds: readonly string[]
}) {
  const scope = useMemo(() => ({ assetId: asset.id }), [asset.id])
  const { transactions, loading, error, refetch, filters, setFilters, hiddenInterestCount } =
    useTransactionLog(scope)
  const { labelById } = usePlatformLabels()

  if (error) return <LoadError onRetry={() => void refetch()} />
  if (loading) return null
  return (
    <>
      {groupByPlace(transactions, heldPlaceIds).map(({ placeId, rows }) => (
        <section key={placeId}>
          <GroupLabel>{labelById(placeId)}</GroupLabel>
          {rows.map((tx) => (
            <TransactionRow key={tx.id} tx={tx} asset={asset} />
          ))}
        </section>
      ))}
      {hiddenInterestCount > 0 && (
        <Row
          title={SHOW_INTEREST_LABEL}
          value={hiddenInterestCount}
          onClick={() => setFilters({ ...filters, showInterest: true })}
        />
      )}
    </>
  )
}

function TransactionRow({ tx, asset }: { tx: TransactionWithDetails; asset: Asset }) {
  const { openTransactionModal } = useTransactionModal()
  const { transactions: all } = useTransactionData()
  const { labelById } = usePlatformLabels()
  const { native, hide } = useNextMoney()

  const route = transferRoute(tx, all)
  const quantity = hide(formatTxQuantity(tx.amount))
  const currency = isFiatCurrency(tx.price_currency) ? tx.price_currency : DEFAULT_CURRENCY
  const total = native(isPaid(tx.type) ? -tx.total_cost : tx.total_cost, currency, true)
  const detail = [
    formatTxDate(tx.date),
    // Cash counts in its own amount, which is already the value on the right.
    route ? `${labelById(route.from)} → ${labelById(route.to)}` : asset.is_currency ? null : quantity,
  ]

  return (
    <Row
      title={(route ? TRANSFER_PAIR_DISPLAY : TRANSACTION_TYPE_DISPLAY[tx.type]).label}
      detail={detail.filter(Boolean).join(" · ")}
      value={route ? quantity : total}
      onClick={() => openTransactionModal({ edit: tx })}
    />
  )
}
