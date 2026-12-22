import { useMemo, useState } from "react"
import type { useAssetDetail } from "@/hooks/useAssetDetail"
import type { EnrichedAsset } from "@/hooks/usePortfolio"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { bn, BN_HUNDRED } from "@/lib/config"
import { NOW_LABEL } from "@/lib/constants/app"
import type { Asset } from "@/types/database"
import { buildAssetChart, paidCostUsd } from "@/next/asset/assetChart"
import { ScrubChart } from "@/next/components/ScrubChart"
import { useChartHeight } from "@/next/desktop/useChartHeight"
import { chartDayLabel, chartStartLabel } from "@/next/lib/chartLabels"
import { formatReturn, MISSING, toneClass } from "@/next/lib/format"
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

/** Value and gain, and their history. */
export function AssetPosition({ asset, enriched, detail }: {
  asset: Asset
  enriched: EnrichedAsset
  detail: AssetDetail
}) {
  const { currency, native, gain } = useNextMoney()
  const { transactions } = useOwnerScope()
  const [touched, setTouched] = useState<number | null>(null)
  const { held, history } = detail
  const chartHeight = useChartHeight(330, 440)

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
          height={chartHeight}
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
    </>
  )
}
