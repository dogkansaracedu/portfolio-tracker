import { useNavigate } from "react-router"
import { AssetIcon } from "@/components/common/AssetIcon"
import { usePortfolio, type EnrichedAsset, type GroupBy, type ReturnMode } from "@/hooks/usePortfolio"
import { bn, BN_ZERO } from "@/lib/config"
import { rowFigures } from "@/lib/portfolio/row-figures"
import { ListMessage, NO_RESULTS } from "@/next/components/ListMessage"
import { GroupLabel, Row } from "@/next/components/Row"
import { ScreenSkeleton } from "@/next/components/Screen"
import { formatReturn, MISSING, toneClass } from "@/next/lib/format"
import { formatQuantity } from "@/next/lib/formatQuantity"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { groupRows } from "@/next/portfolio/groupRows"

export function PortfolioList({ mode, query, groupBy }: {
  mode: ReturnMode
  query: string
  groupBy: GroupBy
}) {
  const { groups, loading, dailyReturnAvailable } = usePortfolio({ groupBy, sortBy: "value" })
  const { money } = useNextMoney()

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
            value={money(
              rows.reduce((sum, a) => sum.plus(bn(a.currentValueUsd)), BN_ZERO).toNumber(),
            )}
          >
            {label}
          </GroupLabel>
          {rows.map((asset) => (
            <AssetRow
              key={asset.id}
              asset={asset}
              mode={mode}
              dailyReturnAvailable={dailyReturnAvailable}
            />
          ))}
        </section>
      ))}
    </div>
  )
}

function AssetRow({ asset, mode, dailyReturnAvailable }: {
  asset: EnrichedAsset
  mode: ReturnMode
  dailyReturnAvailable: boolean
}) {
  const navigate = useNavigate()
  const { currency, money, gain, hide, quantityLocale } = useNextMoney()
  // After tax where tax is due, like the classic row's headline figure.
  const { showReturn, netUsd, netPct } = rowFigures(asset, mode, dailyReturnAvailable, currency)
  const tone = toneClass(netUsd)
  const flat = !showReturn || tone === toneClass(0)
  return (
    <Row
      icon={<AssetIcon asset={asset} size="lg" className="size-9" />}
      title={tickerLabel(asset.ticker)}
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
