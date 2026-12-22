import { useMemo, useState, type ReactNode } from "react"
import type { useAssetDetail } from "@/hooks/useAssetDetail"
import type { EnrichedAsset } from "@/hooks/usePortfolio"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { bn, BN_HUNDRED } from "@/lib/config"
import { NOW_LABEL } from "@/lib/constants/app"
import { DAILY_RETURN_LABEL, REALIZED_LABEL, TOTAL_PNL_LABEL } from "@/lib/constants/returns"
import { formatAmount } from "@/lib/prices"
import type { Asset } from "@/types/database"
import { buildAssetChart, paidCostUsd } from "@/next/asset/assetChart"
import { quoteCurrency } from "@/next/asset/quote"
import { ScrubChart } from "@/next/components/ScrubChart"
import { chartDayLabel, chartStartLabel } from "@/next/lib/chartLabels"
import { formatPrice, formatReturn, formatShare, MISSING, toneClass } from "@/next/lib/format"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { cn } from "@/lib/utils"

type AssetDetail = ReturnType<typeof useAssetDetail>
interface Gain {
  usd: number
  pct: number | null
}

/** The open position's gain, as the classic page heads it: over paid cost, and
 *  after the accrued tax on an asset taxed at source. */
function openGain(e: EnrichedAsset): Gain {
  if (e.taxAccrualUsd <= 0) return { usd: e.gainUsd, pct: e.returnOnPaidCostPct }
  const net = bn(e.gainUsd).minus(e.taxAccrualUsd)
  return {
    usd: net.toNumber(),
    pct: e.paidCostUsd > 0 ? net.div(e.paidCostUsd).times(BN_HUNDRED).toNumber() : null,
  }
}

/** Value and gain, their history, and the facts of the position. */
export function AssetPosition({ asset, enriched, detail }: {
  asset: Asset
  enriched: EnrichedAsset
  detail: AssetDetail
}) {
  const { currency, native, gain, hide } = useNextMoney()
  const { transactions } = useOwnerScope()
  const [touched, setTouched] = useState<number | null>(null)
  const { held, history } = detail

  const chart = useMemo(
    () => buildAssetChart(history, transactions.filter((t) => t.asset_id === asset.id), currency),
    [history, transactions, asset.id, currency],
  )
  const last = chart.times.length - 1

  const now = {
    value: held ? native(currency === "USD" ? enriched.currentValueUsd : enriched.currentValueTry, currency) : native(0, currency),
    gain: held ? openGain(enriched) : null,
  }
  // The last point of a held position is the live one: the headline itself.
  const reading = (i: number | null): { value: string; gain: Gain | null } => {
    if (i === null || i > last || (held && i === last)) return now
    const p = chart.points[i]
    const value = chart.values[i]
    if (!p || value === null) return { value: MISSING, gain: null }
    const cost = paidCostUsd(p)
    const usd = bn(p.valueUsd).minus(cost)
    return {
      value: native(value, currency),
      gain: {
        usd: usd.toNumber(),
        pct: cost > 0 ? usd.div(cost).times(BN_HUNDRED).toNumber() : null,
      },
    }
  }
  const dayName = (i: number) =>
    held && i === last ? NOW_LABEL : chartDayLabel(chart.times[i])

  const shown = reading(touched)
  const lineTone = held ? (now.gain?.usd ?? 0) : detail.totalPnlUsd

  return (
    <>
      <div className="px-5 tabular-nums">
        <p className="text-[clamp(34px,11.3vw,44px)] leading-[1.1] font-[650] tracking-[-0.035em]">
          {shown.value}
        </p>
        <p className={cn("flex h-11 items-center gap-1.5 text-lg font-[550]", toneClass(shown.gain?.usd ?? 0))}>
          {shown.gain && (
            <>
              <span>{gain(shown.gain.usd)}</span>
              {shown.gain.pct !== null && <span>{formatReturn(shown.gain.pct, 2)}</span>}
            </>
          )}
        </p>
      </div>

      {last >= 1 && (
        <ScrubChart
          times={chart.times}
          lines={[{
            key: "value",
            values: chart.values,
            color: lineTone < 0 ? "var(--nx-down)" : "var(--nx-up)",
          }]}
          invested={chart.cost}
          dots={chart.dots}
          startLabel={chartStartLabel(chart.times)}
          endLabel={dayName(touched !== null && touched <= last ? touched : last)}
          label={`${tickerLabel(asset.ticker)} value and cost`}
          describe={(i) => {
            const { value, gain: g } = reading(i)
            return [dayName(i), value, g && gain(g.usd)].filter(Boolean).join(", ")
          }}
          onScrub={setTouched}
        />
      )}

      <dl className="grid grid-cols-2 gap-x-5 gap-y-4 px-5 pt-[22px] pb-2 tabular-nums">
        {held ? (
          <>
            <Fact label="Quantity">
              {hide(formatAmount(enriched.totalBalance, enriched.category, enriched.ticker))}
            </Fact>
            <Fact label="Avg cost">{hide(averageCost(asset, enriched))}</Fact>
            <Fact label={DAILY_RETURN_LABEL}>
              {detail.dailyReturnAvailable ? (
                <Signed usd={enriched.dailyReturnUsd} />
              ) : (
                MISSING
              )}
            </Fact>
            <Fact label="Share">{formatShare(enriched.allocationPct)}</Fact>
          </>
        ) : (
          <>
            <Fact label={TOTAL_PNL_LABEL}>
              <Signed usd={detail.totalPnlUsd} pct={detail.mwrCumulativePct} />
            </Fact>
            <Fact label={REALIZED_LABEL}>
              <Signed usd={detail.realizedPnlUsd} pct={detail.realizedPnlPct} />
            </Fact>
          </>
        )}
      </dl>
    </>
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
    <div className="min-w-0">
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
