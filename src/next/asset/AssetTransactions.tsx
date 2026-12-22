import { useMemo } from "react"
import { formatTxDate } from "@/components/transactions/transactionRowModel"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { usePlatformLabels } from "@/hooks/usePlatformLabels"
import { useTransactionLog } from "@/hooks/useTransactionLog"
import { SHOW_INTEREST_LABEL } from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"
import type { Asset } from "@/types/database"
import { groupByPlace } from "@/next/asset/transactionGroups"
import { GroupLabel, Row } from "@/next/components/Row"
import { LoadError } from "@/next/components/Screen"
import { TransactionTable } from "@/next/asset/TransactionTable"
import { useTransactionText } from "@/next/asset/useTransactionText"
import { useIsDesktop } from "@/next/lib/useIsDesktop"

/** The asset's transactions under the place they happened at; on a laptop one
 *  table, newest first. Tapping one opens the edit form. */
export function AssetTransactions({ asset, heldPlaceIds }: {
  asset: Asset
  heldPlaceIds: readonly string[]
}) {
  const scope = useMemo(() => ({ assetId: asset.id }), [asset.id])
  const { transactions, loading, error, refetch, filters, setFilters, hiddenInterestCount } =
    useTransactionLog(scope)
  const { labelById } = usePlatformLabels()
  const desktop = useIsDesktop()

  if (error) return <LoadError onRetry={() => void refetch()} />
  if (loading) return null
  return (
    <>
      {desktop ? (
        <TransactionTable transactions={transactions} asset={asset} />
      ) : (
        groupByPlace(transactions, heldPlaceIds).map(({ placeId, rows }) => (
          <section key={placeId}>
            <GroupLabel>{labelById(placeId)}</GroupLabel>
            {rows.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} asset={asset} />
            ))}
          </section>
        ))
      )}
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
  const { type, quantity, total, route } = useTransactionText()(tx)
  const detail = [
    formatTxDate(tx.date),
    // Cash counts in its own amount, which is already the value on the right.
    route ?? (asset.is_currency ? null : quantity),
  ]

  return (
    <Row
      title={type}
      detail={detail.filter(Boolean).join(" · ")}
      value={route ? quantity : total}
      onClick={() => openTransactionModal({ edit: tx })}
    />
  )
}
