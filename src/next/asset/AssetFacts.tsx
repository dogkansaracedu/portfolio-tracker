import type { ReactNode } from "react"
import type { useAssetDetail } from "@/hooks/useAssetDetail"
import type { EnrichedAsset } from "@/hooks/usePortfolio"
import { bn } from "@/lib/config"
import {
  DAILY_RETURN_LABEL, MWR_LABEL, MWR_PER_YEAR_SUFFIX, REALIZED_LABEL, TOTAL_PNL_LABEL,
} from "@/lib/constants/returns"
import { formatAmount } from "@/lib/prices"
import type { Asset } from "@/types/database"
import { quoteCurrency } from "@/next/asset/quote"
import { formatPrice, formatReturn, formatShare, MISSING, toneClass } from "@/next/lib/format"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { useNextMoney } from "@/next/lib/useNextMoney"

/** The facts of the position: four on a phone, all of them on a laptop, where
 *  the ones a phone keeps under Details fit in the side column. */
export function AssetFacts({ asset, enriched, detail }: {
  asset: Asset
  enriched: EnrichedAsset
  detail: ReturnType<typeof useAssetDetail>
}) {
  const { money, hide } = useNextMoney()
  const desktop = useIsDesktop()
  const { held, realizedPnlUsd, mwrAnnualizedPct, incomeUsd, taxesUsd, feesUsd } = detail
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-4 px-5 pt-[22px] pb-2 tabular-nums lg:grid-cols-1 lg:gap-0 lg:pt-1">
      {held && (
        <>
          <Fact label="Quantity">
            {hide(formatAmount(enriched.totalBalance, enriched.category, enriched.ticker))}
          </Fact>
          <Fact label="Avg cost">{hide(averageCost(asset, enriched))}</Fact>
          <Fact label={DAILY_RETURN_LABEL}>
            {detail.dailyReturnAvailable ? (
              <Signed usd={enriched.dailyReturnUsd} pct={desktop ? enriched.dailyReturnPct : null} />
            ) : (
              MISSING
            )}
          </Fact>
          <Fact label="Share">{formatShare(enriched.allocationPct)}</Fact>
        </>
      )}
      {(desktop || !held) && (
        <Fact label={TOTAL_PNL_LABEL}>
          <Signed usd={detail.totalPnlUsd} pct={detail.mwrCumulativePct} />
        </Fact>
      )}
      {desktop && mwrAnnualizedPct !== null && (
        <Fact label={`${MWR_LABEL}${MWR_PER_YEAR_SUFFIX}`}>
          <span className={toneClass(mwrAnnualizedPct)}>{formatReturn(mwrAnnualizedPct)}</span>
        </Fact>
      )}
      {(!held || (desktop && realizedPnlUsd !== 0)) && (
        <Fact label={REALIZED_LABEL}>
          <Signed usd={realizedPnlUsd} pct={detail.realizedPnlPct} />
        </Fact>
      )}
      {desktop && (
        <>
          {incomeUsd !== 0 && <Fact label="Income"><Signed usd={incomeUsd} /></Fact>}
          {taxesUsd !== 0 && <Fact label="Taxes withheld">{money(-taxesUsd)}</Fact>}
          {enriched.taxAccrualUsd > 0 && (
            <Fact label="Tax accrued">{money(-enriched.taxAccrualUsd)}</Fact>
          )}
          {feesUsd !== 0 && <Fact label="Fees">{money(-feesUsd)}</Fact>}
        </>
      )}
    </dl>
  )
}

/** Paid cost per unit, so quantity × cost, value and gain agree. */
function averageCost(asset: Asset, e: EnrichedAsset): string {
  if (e.totalBalance <= 0) return MISSING
  if (quoteCurrency(asset) === "TRY" && e.nativeCurrency === "TRY" && e.paidCostNative !== null) {
    return formatPrice(bn(e.paidCostNative).div(e.totalBalance).toNumber(), "TRY")
  }
  return formatPrice(bn(e.paidCostUsd).div(e.totalBalance).toNumber(), "USD")
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 lg:flex lg:min-h-9 lg:items-center lg:justify-between lg:gap-3">
      <dt className="text-sm text-(--nx-mut)">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}

function Signed({ usd, pct = null }: { usd: number; pct?: number | null }) {
  const { gain } = useNextMoney()
  return (
    <span className={toneClass(usd)}>
      {gain(usd)}
      {pct !== null && ` · ${formatReturn(pct)}`}
    </span>
  )
}
