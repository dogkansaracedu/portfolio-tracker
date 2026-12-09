import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router"
import { useTransactionLog } from "@/hooks/useTransactionLog"
import { useRealizedPnL } from "@/hooks/useRealizedPnL"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { TransactionSummary } from "@/components/transactions/TransactionSummary"
import { TransactionFilters } from "@/components/transactions/TransactionFilters"
import { TransactionList } from "@/components/transactions/TransactionList"
import { BulkDeleteBar } from "@/components/transactions/BulkDeleteBar"
import {
  pruneSelection,
  selectAllState,
  toggleSelected,
} from "@/components/transactions/bulkSelection"
import { PageHeading } from "@/components/common/PageHeading"
import { Button } from "@/components/ui/button"
import { PlusIcon, TableIcon } from "lucide-react"
import { BULK_ADD_ROUTE } from "@/lib/constants/app"
import { ADD_TRANSACTION_LABEL } from "@/lib/constants/transaction-types"
import {
  fetchLinkedChildrenForParents,
  type TransactionWithDetails,
} from "@/lib/queries/transactions"

export default function TransactionsPage() {
  const {
    transactions,
    loading,
    filters,
    setFilters,
    summary,
    hiddenInterestCount,
    filtered,
  } = useTransactionLog()
  const { currency } = useDisplayCurrency()
  const realizedByTx = useRealizedPnL()
  const { openTransactionModal } = useTransactionModal()
  const [childMap, setChildMap] = useState<Map<string, TransactionWithDetails>>(
    new Map(),
  )

  // Bulk-delete selection — always a subset of the rows on screen, so a
  // filter change drops whatever it hides.
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const visibleIds = useMemo(
    () => transactions.map((t) => t.id),
    [transactions],
  )
  // Prune during render (React's "adjust state on prop change" pattern), so a
  // hidden row is never shown as selected for even one frame.
  const [prunedFor, setPrunedFor] = useState(visibleIds)
  if (prunedFor !== visibleIds) {
    setPrunedFor(visibleIds)
    setSelected(pruneSelection(selected, visibleIds))
  }
  const allState = selectAllState(selected, visibleIds)
  const toggleAll = (on: boolean) => setSelected(new Set(on ? visibleIds : []))
  const clearSelection = () => setSelected(new Set())

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const parentIds = transactions
        .filter((t) => t.linked_tx_id == null)
        .map((t) => t.id)
      if (parentIds.length === 0) {
        if (!cancelled) setChildMap(new Map())
        return
      }
      const next = await fetchLinkedChildrenForParents(parentIds)
      if (!cancelled) setChildMap(next)
    })()
    return () => {
      cancelled = true
    }
  }, [transactions])

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <PageHeading
          title="Transactions"
          subtitle="View and filter your transaction history."
        />
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to={BULK_ADD_ROUTE} />}
          >
            <TableIcon className="size-4" />
            Bulk add
          </Button>
          <Button onClick={() => openTransactionModal()}>
            <PlusIcon className="size-4" />
            {ADD_TRANSACTION_LABEL}
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <TransactionSummary summary={summary} />

      {/* Filters */}
      <TransactionFilters
        filters={filters}
        onFiltersChange={setFilters}
        hiddenInterestCount={hiddenInterestCount}
      />

      {/* Transaction list, with the selection bar above it while rows are
          selected. Grouped so the page's section gap doesn't separate them
          and the bar's sticky range spans the list. No scroll anchoring:
          the bar compensates its own insertion (see BulkDeleteBar). */}
      <div className="space-y-2 [overflow-anchor:none]">
        <BulkDeleteBar
          selected={selected}
          allState={allState}
          onSelectAll={toggleAll}
          onClear={clearSelection}
          childMap={childMap}
        />
        <TransactionList
          transactions={transactions}
          loading={loading}
          currency={currency}
          childMap={childMap}
          realizedByTx={realizedByTx}
          filtered={filtered}
          selection={{
            selected,
            allState,
            onToggle: (id, on) =>
              setSelected((prev) => toggleSelected(prev, id, on)),
            onToggleAll: toggleAll,
          }}
        />
      </div>
    </div>
  )
}
