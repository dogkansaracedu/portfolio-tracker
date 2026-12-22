import { Suspense, useEffect, useState } from "react"
import { useLocation, useNavigate } from "react-router"
import { ChevronDown, ChevronRight } from "lucide-react"
import { AssetIncomeCosts } from "@/components/asset-detail/AssetIncomeCosts"
import { AssetInterestSection } from "@/components/asset-detail/AssetInterestSection"
import { AssetPositionSummary } from "@/components/asset-detail/AssetPositionSummary"
import { AssetHistoryChart } from "@/components/charts/LazyChart"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import type { useAssetDetail } from "@/hooks/useAssetDetail"
import type { EnrichedAsset } from "@/hooks/usePortfolio"
import { BULK_ADD_ROUTE } from "@/lib/constants/app"
import { CATEGORY_LABELS } from "@/lib/constants/assets"
import { INTEREST_SECTION_ANCHOR } from "@/lib/constants/interest"
import type { Asset } from "@/types/database"
import { Row } from "@/next/components/Row"
import { cn } from "@/lib/utils"

/** Everything the classic page offers beyond this screen, as it is there. A
 *  link to the interest section (a badge, a term note) opens it. */
export function AssetDetails({ asset, enriched, detail }: {
  asset: Asset
  enriched: EnrichedAsset
  detail: ReturnType<typeof useAssetDetail>
}) {
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { currency } = useDisplayCurrency()
  const toInterest = hash === `#${INTEREST_SECTION_ANCHOR}`
  const [open, setOpen] = useState(toInterest)

  useEffect(() => {
    if (toInterest) document.getElementById(INTEREST_SECTION_ANCHOR)?.scrollIntoView()
  }, [toInterest])

  return (
    <section>
      <Row
        title="Details"
        value={
          <ChevronDown
            aria-hidden
            className={cn("size-5 text-(--nx-mut) transition-transform motion-reduce:transition-none", open && "rotate-180")}
          />
        }
        expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <div className="space-y-4 px-5 pt-1 pb-4">
          <p className="text-sm text-(--nx-mut)">
            {[asset.name, CATEGORY_LABELS[asset.category] ?? asset.category, ...(asset.tags ?? [])].join(" · ")}
          </p>
          <AssetPositionSummary
            enriched={enriched}
            held={detail.held}
            realizedPnlUsd={detail.realizedPnlUsd}
            realizedPnlPct={detail.realizedPnlPct}
            totalPnlUsd={detail.totalPnlUsd}
            mwrCumulativePct={detail.mwrCumulativePct}
            mwrAnnualizedPct={detail.mwrAnnualizedPct}
            dailyReturnAvailable={detail.dailyReturnAvailable}
          />
          <AssetIncomeCosts
            incomeUsd={detail.incomeUsd}
            taxesUsd={detail.taxesUsd}
            feesUsd={detail.feesUsd}
          />
          <AssetInterestSection asset={asset} />
          <Suspense fallback={<div className="h-[300px]" />}>
            <AssetHistoryChart history={detail.history} currency={currency} />
          </Suspense>
          <div className="-mx-5">
            <Row
              title="Edit transactions"
              value={<ChevronRight aria-hidden className="size-5 text-(--nx-mut)" />}
              onClick={() => navigate(`${BULK_ADD_ROUTE}/${asset.id}`)}
            />
          </div>
        </div>
      )}
    </section>
  )
}
