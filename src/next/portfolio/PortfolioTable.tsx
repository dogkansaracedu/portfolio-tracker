import { useMemo } from "react"
import { Link, useNavigate } from "react-router"
import { AssetIcon } from "@/components/common/AssetIcon"
import { useAssets } from "@/hooks/useAssets"
import { usePersistedState } from "@/hooks/usePersistedState"
import { usePortfolio, type EnrichedAsset, type GroupBy, type ReturnMode } from "@/hooks/usePortfolio"
import { assetClass } from "@/lib/assetClass"
import { DAILY_RETURN_LABEL, GAIN_LABEL } from "@/lib/constants/returns"
import { rowFigures } from "@/lib/portfolio/row-figures"
import type { Asset } from "@/types/database"
import { averageCost } from "@/next/asset/averageCost"
import { unitPrice } from "@/next/asset/unitPrice"
import { ListMessage, NO_RESULTS } from "@/next/components/ListMessage"
import { ScreenSkeleton } from "@/next/components/Screen"
import { ROW, TABLE, TableHead, Td, Th } from "@/next/components/Table"
import { CLASS_STYLE } from "@/next/lib/classStyle"
import { formatReturn, formatShare, isFlat, MISSING, toneClass } from "@/next/lib/format"
import { formatQuantity } from "@/next/lib/formatQuantity"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { groupRows } from "@/next/portfolio/groupRows"
import {
  DEFAULT_SORT, nextSort, sumRows, tableGroups, type Sort, type SortKey,
} from "@/next/portfolio/tableRows"
import { cn } from "@/lib/utils"

/** Dropped first when the window is narrow. */
const WIDE = "hidden xl:table-cell"
const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: "asset", label: "Asset", className: "w-full text-left" },
  { key: "quantity", label: "Quantity" },
  { key: "price", label: "Price", className: WIDE },
  { key: "cost", label: "Avg cost", className: WIDE },
  { key: "value", label: "Value", className: "min-w-24" },
  { key: "share", label: "Share" },
  { key: "today", label: DAILY_RETURN_LABEL, className: "min-w-24" },
  { key: "gain", label: GAIN_LABEL, className: "min-w-28" },
]

export function PortfolioTable({ query, groupBy }: { query: string; groupBy: GroupBy }) {
  const { groups, loading, dailyReturnAvailable } = usePortfolio(groupBy)
  const { assets } = useAssets()
  const assetById = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])
  const [sort, setSort] = usePersistedState<Sort>("next.portfolioSort", DEFAULT_SORT)

  if (loading) return <ScreenSkeleton />
  const shown = tableGroups(groups, query, sort, groupBy)
  if (shown.length === 0) {
    return <ListMessage>{query.trim() ? NO_RESULTS : "No assets"}</ListMessage>
  }
  // Of everything held: a search must not stretch the bars.
  const topShare = Math.max(
    ...groupRows(groups, "", groupBy).flatMap(({ rows }) => rows).map((a) => a.allocationPct),
  )

  return (
    <div className="px-2 pb-7">
      <table className={TABLE} aria-label="Assets">
        <TableHead>
          <tr>
            {COLUMNS.map(({ key, label, className }) => (
              <Th
                key={key}
                className={className}
                sorted={sort.key === key ? (sort.desc ? "descending" : "ascending") : undefined}
                onSort={() => setSort(nextSort(sort, key))}
              >
                {label}
              </Th>
            ))}
          </tr>
          <SumRow label="Total" rows={shown.flatMap(({ rows }) => rows)} dailyReturnAvailable={dailyReturnAvailable} total />
        </TableHead>
        {shown.map(({ key, label, rows }) => (
          <tbody key={key}>
            {label && <SumRow label={label} rows={rows} dailyReturnAvailable={dailyReturnAvailable} />}
            {rows.map((asset) => (
              <AssetRow
                key={asset.id}
                asset={asset}
                source={assetById.get(asset.id)}
                dailyReturnAvailable={dailyReturnAvailable}
                topShare={topShare}
              />
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

/** The sums of the rows under it: a class, a place, or everything listed. */
function SumRow({ label, rows, dailyReturnAvailable, total = false }: {
  label: string
  rows: EnrichedAsset[]
  dailyReturnAvailable: boolean
  total?: boolean
}) {
  const { money, gain } = useNextMoney()
  const { valueUsd, sharePct, todayUsd, todayPct, gainUsd, gainPct } = sumRows(rows)
  const signed = (usd: number, pct: number | null) =>
    isFlat(usd) ? <Gain amount={MISSING} /> : (
      <Gain amount={gain(usd)} pct={pct === null ? "" : formatReturn(pct)} />
    )
  return (
    <tr
      className={
        total
          ? "font-semibold [&>*]:h-9 [&>*]:border-b [&>*]:border-(--nx-line) [&>*]:pb-2"
          : "font-[550] text-(--nx-mut) [&>*]:h-12 [&>*]:pt-3"
      }
    >
      <th scope={total ? "row" : "rowgroup"} className="text-left font-[inherit]">{label}</th>
      <Td />
      <Td className={WIDE} />
      <Td className={WIDE} />
      <Td>{money(valueUsd)}</Td>
      <Td>{formatShare(sharePct)}</Td>
      <Td className="leading-[1.3]">{dailyReturnAvailable ? signed(todayUsd, todayPct) : MISSING}</Td>
      <Td className="leading-[1.3]">{signed(gainUsd, gainPct)}</Td>
    </tr>
  )
}

function AssetRow({ asset, source, dailyReturnAvailable, topShare }: {
  asset: EnrichedAsset
  source: Asset | undefined
  dailyReturnAvailable: boolean
  topShare: number
}) {
  const navigate = useNavigate()
  const { money, hide, quantityLocale } = useNextMoney()
  const avgCost = source ? averageCost(source, asset) : null
  const to = `/assets/${asset.id}`
  return (
    <tr
      // The link itself is left to the router, so ⌘-click opens a new tab.
      onClick={(e) => !(e.target as Element).closest("a") && navigate(to)}
      className={cn(ROW, "[&>td]:h-12 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl")}
    >
      <Td className="max-w-0 text-left leading-[1.3]">
        <Link to={to} className="flex items-center gap-3 rounded-md">
          <AssetIcon asset={asset} className="size-8" />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{tickerLabel(asset.ticker)}</span>
            <span className="block truncate text-[13px] text-(--nx-mut)">{asset.name}</span>
          </span>
        </Link>
      </Td>
      <Td>{hide(formatQuantity(asset.totalBalance, asset.category, quantityLocale))}</Td>
      <Td className={WIDE}>{(source && unitPrice(source, asset)) ?? MISSING}</Td>
      <Td className={cn(WIDE, "text-(--nx-mut)")}>
        {avgCost === null ? MISSING : hide(avgCost)}
      </Td>
      <Td className="font-semibold">{money(asset.currentValueUsd)}</Td>
      <Td>
        <span className="flex items-center justify-end">
          <span aria-hidden className="hidden w-12 xl:block">
            <span
              className="block h-1.5 min-w-0.5 rounded-sm"
              style={{
                width: `${topShare > 0 ? (Math.max(0, asset.allocationPct) / topShare) * 100 : 0}%`,
                background: CLASS_STYLE[assetClass(asset)].color,
              }}
            />
          </span>
          <span className="min-w-10">{formatShare(asset.allocationPct)}</span>
        </span>
      </Td>
      <GainCell asset={asset} mode="daily" dailyReturnAvailable={dailyReturnAvailable} />
      <GainCell asset={asset} mode="total" dailyReturnAvailable={dailyReturnAvailable} />
    </tr>
  )
}

function GainCell({ asset, mode, dailyReturnAvailable }: {
  asset: EnrichedAsset
  mode: ReturnMode
  dailyReturnAvailable: boolean
}) {
  const { currency, gain } = useNextMoney()
  // After tax where tax is due, like the phone's row.
  const { showReturn, netUsd, netPct } = rowFigures(asset, mode, dailyReturnAvailable, currency)
  const flat = !showReturn || isFlat(netUsd)
  return (
    <Td className={cn("leading-[1.3] font-medium", toneClass(flat ? 0 : netUsd))}>
      {flat ? <Gain amount={MISSING} /> : (
        <Gain amount={gain(netUsd)} pct={netPct === null ? "" : formatReturn(netPct)} />
      )}
    </Td>
  )
}

/** Two lines like the asset's name beside it: the amount, its percent below. */
function Gain({ amount, pct }: { amount: string; pct?: string }) {
  return (
    <>
      <span className="block">{amount}</span>
      {pct && <span className="block text-[13px] font-normal">{pct}</span>}
    </>
  )
}
