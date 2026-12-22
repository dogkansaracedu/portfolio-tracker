import { useMemo } from "react"
import { formatTxDate } from "@/components/transactions/transactionRowModel"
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
import { useEditTransaction } from "@/next/lib/useEditTransaction"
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
  const textOf = useTransactionText()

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
              <TransactionRow key={tx.id} tx={tx} asset={asset} text={textOf(tx)} />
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

function TransactionRow({ tx, asset, text }: {
  tx: TransactionWithDetails
  asset: Asset
  text: ReturnType<ReturnType<typeof useTransactionText>>
}) {
  const edit = useEditTransaction()
  const { type, quantity, total, sale, route } = text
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
      note={sale?.text}
      noteClass={sale?.tone}
      onClick={() => edit(tx)}
    />
  )
}
