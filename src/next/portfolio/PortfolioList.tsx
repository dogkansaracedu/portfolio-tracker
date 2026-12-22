import { useMemo } from "react"
import { useNavigate } from "react-router"
import { AssetIcon } from "@/components/common/AssetIcon"
import { useAssets } from "@/hooks/useAssets"
import { usePortfolio, type EnrichedAsset, type GroupBy, type ReturnMode } from "@/hooks/usePortfolio"
import { isDollar } from "@/lib/constants/assets"
import { rowFigures } from "@/lib/portfolio/row-figures"
import { cn } from "@/lib/utils"
import type { Asset } from "@/types/database"
import { unitPrice } from "@/next/asset/unitPrice"
import { ListMessage, NO_RESULTS } from "@/next/components/ListMessage"
import { GroupLabel, Row } from "@/next/components/Row"
import { ScreenSkeleton } from "@/next/components/Screen"
import { formatReturn, isFlat, MISSING, toneClass } from "@/next/lib/format"
import { formatQuantity } from "@/next/lib/formatQuantity"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { groupRows } from "@/next/portfolio/groupRows"
import { sumRows } from "@/next/portfolio/tableRows"

export function PortfolioList({ mode, query, groupBy }: {
  mode: ReturnMode
  query: string
  groupBy: GroupBy
}) {
  const { groups, loading, dailyReturnAvailable } = usePortfolio(groupBy)
  const { assets } = useAssets()
  const assetById = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])

  if (loading) return <ScreenSkeleton />
  const shown = groupRows(groups, query, groupBy)
  if (shown.length === 0) {
    return <ListMessage>{query.trim() ? NO_RESULTS : "No assets"}</ListMessage>
  }
  return (
    <div className="pb-7">
      {shown.map(({ key, label, rows }) => (
        <section key={key}>
          <GroupLabel
            value={<GroupSum rows={rows} mode={mode} dailyReturnAvailable={dailyReturnAvailable} />}
          >
            {label}
          </GroupLabel>
          {rows.map((asset) => (
            <AssetRow
              key={asset.id}
              asset={asset}
              source={assetById.get(asset.id)}
              mode={mode}
              dailyReturnAvailable={dailyReturnAvailable}
            />
          ))}
        </section>
      ))}
    </div>
  )
}

/** The return of the rows under the label, then their value. */
function GroupSum({ rows, mode, dailyReturnAvailable }: {
  rows: EnrichedAsset[]
  mode: ReturnMode
  dailyReturnAvailable: boolean
}) {
  const { money } = useNextMoney()
  const sums = sumRows(rows)
  const daily = mode === "daily"
  const usd = daily ? sums.todayUsd : sums.gainUsd
  const pct = daily ? sums.todayPct : sums.gainPct
  const shown = pct !== null && !isFlat(usd) && (!daily || dailyReturnAvailable)
  return (
    <>
      {shown && <span className={cn("mr-3", toneClass(usd))}>{formatReturn(pct)}</span>}
      {money(sums.valueUsd)}
    </>
  )
}

/** Dollars and lira are the units everything else is priced in. */
const isPricingCash = (asset: Asset) =>
  isDollar(asset) || (asset.is_currency && asset.ticker === "TRY")

function AssetRow({ asset, source, mode, dailyReturnAvailable }: {
  asset: EnrichedAsset
  source: Asset | undefined
  mode: ReturnMode
  dailyReturnAvailable: boolean
}) {
  const navigate = useNavigate()
  const { currency, money, gain, hide, quantityLocale } = useNextMoney()
  // After tax where tax is due.
  const { showReturn, netUsd, netPct } = rowFigures(asset, mode, dailyReturnAvailable, currency)
  const tone = toneClass(netUsd)
  const flat = !showReturn || tone === toneClass(0)
  const price = source && !isPricingCash(source) ? unitPrice(source, asset) : null
  return (
    <Row
      icon={<AssetIcon asset={asset} size="lg" className="size-9" />}
      title={
        <span className="flex items-baseline gap-2">
          <span className="truncate">{tickerLabel(asset.ticker)}</span>
          {price && (
            <span className="shrink-0 text-sm font-normal text-(--nx-mut)">{price}</span>
          )}
        </span>
      }
      detail={hide(formatQuantity(asset.totalBalance, asset.category, quantityLocale))}
      value={money(asset.currentValueUsd)}
      note={
        flat ? MISSING : gain(netUsd) + (netPct === null ? "" : ` · ${formatReturn(netPct)}`)
      }
      noteClass={flat ? undefined : tone}
      onClick={() => navigate(`/assets/${asset.id}`)}
    />
  )
}
