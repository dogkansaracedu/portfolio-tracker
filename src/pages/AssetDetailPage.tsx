import { Suspense, useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router"
import { Button } from "@/components/ui/button"
import { useAssetDetail } from "@/hooks/useAssetDetail"
import { useTransactionLog } from "@/hooks/useTransactionLog"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { HANE_VIEW } from "@/lib/constants/owners"
import { OWNER_VIEW_COPY } from "@/lib/constants/ownerViewRoutes"
import { useRealizedPnL } from "@/hooks/useRealizedPnL"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { AssetDetailHeader } from "@/components/asset-detail/AssetDetailHeader"
import { AssetPositionSummary } from "@/components/asset-detail/AssetPositionSummary"
import { AssetPlatformTable } from "@/components/asset-detail/AssetPlatformTable"
import { AssetIncomeCosts } from "@/components/asset-detail/AssetIncomeCosts"
import { AssetInterestSection } from "@/components/asset-detail/AssetInterestSection"
import { AssetHistoryChart } from "@/components/charts/LazyChart"
import { TransactionList } from "@/components/transactions/TransactionList"
import { TransactionFilters } from "@/components/transactions/TransactionFilters"
import {
  fetchLinkedChildrenForParents,
  type TransactionWithDetails,
} from "@/lib/queries/transactions"

export default function AssetDetailPage() {
  const { assetId } = useParams<{ assetId: string }>()
  const detail = useAssetDetail(assetId)
  const { currency } = useDisplayCurrency()
  const realizedByTx = useRealizedPnL()

  // The Transactions page's log and filters, locked to this asset: the whole
  // history by default, the trades' cash legs left out, interest rows hidden
  // until revealed. Display only — useAssetDetail still reads the full history.
  const logScope = useMemo(() => ({ assetId: assetId ?? "" }), [assetId])
  const {
    transactions,
    loading: txLoading,
    filters,
    setFilters,
    hiddenInterestCount,
    defaultDatePreset,
    filtered,
  } = useTransactionLog(logScope)
  // The platform picker offers only the platforms this asset was ever on
  // (in the owner view's scope).
  const {
    transactions: allTransactions,
    currentOwner,
    setView,
  } = useOwnerScope()
  // In an owner view an asset only the household touched is not "missing":
  // it belongs to another owner. Raw rows decide that.
  const { transactions: householdTransactions } = useTransactionData()
  const householdHasAsset = useMemo(
    () => householdTransactions.some((t) => t.asset_id === assetId),
    [householdTransactions, assetId],
  )
  const assetPlatformIds = useMemo(
    () =>
      new Set(
        allTransactions
          .filter((t) => t.asset_id === assetId)
          .map((t) => t.platform_id),
      ),
    [allTransactions, assetId],
  )
  const [childMap, setChildMap] = useState<Map<string, TransactionWithDetails>>(
    new Map(),
  )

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

  if (detail.loading) {
    return (
      <div className="flex items-center justify-center py-12 text-muted-foreground">
        Loading asset...
      </div>
    )
  }

  if (detail.notFound && currentOwner && householdHasAsset) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16">
        <p className="text-muted-foreground">
          {OWNER_VIEW_COPY.holdsNothing(currentOwner.name)}
        </p>
        <Button variant="outline" onClick={() => setView(HANE_VIEW)}>
          {OWNER_VIEW_COPY.showHane}
        </Button>
      </div>
    )
  }

  if (detail.notFound || !detail.asset || !detail.enriched) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16">
        <p className="text-muted-foreground">
          This asset doesn't exist or has no activity yet.
        </p>
        <Button variant="outline" nativeButton={false} render={<Link to="/portfolio" />}>
          Back to Portfolio
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <AssetDetailHeader asset={detail.asset} enriched={detail.enriched} />

      <AssetPositionSummary
        enriched={detail.enriched}
        held={detail.held}
        realizedPnlUsd={detail.realizedPnlUsd}
        realizedPnlPct={detail.realizedPnlPct}
        totalPnlUsd={detail.totalPnlUsd}
        mwrCumulativePct={detail.mwrCumulativePct}
        mwrAnnualizedPct={detail.mwrAnnualizedPct}
        dailyReturnAvailable={detail.dailyReturnAvailable}
      />

      <Suspense fallback={<div className="h-[300px]" />}>
        <AssetHistoryChart history={detail.history} currency={currency} />
      </Suspense>

      <AssetIncomeCosts
        incomeUsd={detail.incomeUsd}
        taxesUsd={detail.taxesUsd}
        feesUsd={detail.feesUsd}
      />

      {detail.held && (
        <AssetPlatformTable
          slices={detail.platformSlices}
          category={detail.asset.category}
          ticker={detail.asset.ticker}
        />
      )}

      {/* Component 16's management home. Notes only — it reads nothing from
          the P&L engine above and writes nothing back to it. */}
      <AssetInterestSection asset={detail.asset} />

      <div>
        <h2 className="mb-2 text-lg font-semibold">Transactions</h2>
        <div className="mb-3">
          <TransactionFilters
            filters={filters}
            onFiltersChange={setFilters}
            hiddenInterestCount={hiddenInterestCount}
            showAssetFilter={false}
            defaultDatePreset={defaultDatePreset}
            platformIds={assetPlatformIds}
          />
        </div>
        <TransactionList
          transactions={transactions}
          loading={txLoading}
          currency={currency}
          childMap={childMap}
          realizedByTx={realizedByTx}
          filtered={filtered}
        />
      </div>
    </div>
  )
}
