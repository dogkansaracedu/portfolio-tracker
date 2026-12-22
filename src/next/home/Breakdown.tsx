import { Fragment, useMemo, useState, type ReactNode } from "react"
import { useAssets } from "@/hooks/useAssets"
import { useIndexConstituents } from "@/hooks/useIndexConstituents"
import { usePersistedState } from "@/hooks/usePersistedState"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { useRules } from "@/contexts/RulesContext"
import type { PnLSummary } from "@/hooks/usePnLSummary"
import { bn } from "@/lib/config"
import { EXPOSURE_TOP_N } from "@/lib/constants/exposure"
import { RULE_KINDS } from "@/lib/constants/rules"
import { deriveStockExposure } from "@/lib/dashboard/exposure"
import { deriveExposures, ruleOf } from "@/lib/rules/exposure"
import {
  classSlices, currencySlices, limitSlices, placeSlices, type Slice,
} from "@/next/home/slices"
import { ShareBar } from "@/next/home/ShareBar"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { cn } from "@/lib/utils"

const LENSES = [
  { id: "class", label: "Class" },
  { id: "place", label: "Place" },
  { id: "currency", label: "Currency" },
  { id: "stocks", label: "Stocks" },
] as const
type Lens = (typeof LENSES)[number]["id"]
const MAP = { id: "map", label: "Map" } as const

/** The longest bar stops just short of the edge. */
const HEADROOM = 1.04

/** What the portfolio is made of, from the live values behind the total.
 *  A `map` becomes the last tab; a laptop shows it on its own. */
export function Breakdown({ pnl, map }: { pnl: PnLSummary; map?: ReactNode }) {
  const { money } = useNextMoney()
  const { assets } = useAssets()
  const { platformLabelById, isHane, platforms } = useOwnerScope()
  const { rules } = useRules()
  const constituents = useIndexConstituents()
  const [saved, setLens] = usePersistedState<Lens | "map">("next-breakdown", "class")
  const lens = saved === "map" && !map ? "class" : saved
  const [amounts, setAmounts] = useState(false)
  const [allStocks, setAllStocks] = useState(false)

  const { holdingPnLs, totalValueUsd } = pnl
  // Targets and limits are about the household, so one owner's view has none.
  const byLimit = useMemo(
    () => isHane && rules.some((r) => r.kind !== RULE_KINDS.CLASS_TARGET)
      ? limitSlices(deriveExposures(
          holdingPnLs.map((h) => ({ assetId: h.assetId, platformId: h.platformId, valueUsd: h.currentValueUsd })),
          { assets, platforms, rules },
        ))
      : null,
    [isHane, rules, holdingPnLs, assets, platforms],
  )
  const slices = useMemo((): Record<Lens, Slice[]> => ({
    class: classSlices(holdingPnLs).map((slice) => ({
      ...slice,
      mark: isHane ? ruleOf(rules, RULE_KINDS.CLASS_TARGET, slice.key) : undefined,
      markLabel: "target",
    })),
    place: byLimit ?? placeSlices(holdingPnLs, platformLabelById),
    currency: currencySlices(holdingPnLs),
    stocks: constituents === null ? [] : deriveStockExposure(
      // The look-through reads snapshot rows; feed it the live values.
      holdingPnLs.map((h) => ({
        ticker: h.ticker, name: h.ticker, platform: h.platformName,
        amount: 0, price_usd: 0, value_usd: h.currentValueUsd.toNumber(), value_try: 0,
      })),
      assets, constituents, totalValueUsd,
    ).rows.map((row) => ({
      key: row.key, name: tickerLabel(row.ticker), color: "var(--nx-stock)", valueUsd: row.valueUsd,
    })),
  }), [holdingPnLs, totalValueUsd, platformLabelById, constituents, assets, isHane, rules, byLimit])
  const overLimit = byLimit?.some((slice) => slice.over) ?? false

  const all = lens === "map" ? [] : slices[lens]
  const rows = lens === "stocks" && !allStocks ? all.slice(0, EXPOSURE_TOP_N) : all
  const shareOf = (usd: number) =>
    totalValueUsd > 0 ? bn(usd).div(totalValueUsd).times(100).toNumber() : 0
  const scale = Math.max(0, ...rows.flatMap((row) => [shareOf(row.valueUsd), row.mark ?? 0])) * HEADROOM

  return (
    <section aria-label="Breakdown" className="pb-7">
      <div role="group" aria-label="Breakdown by" className="mt-6.5 flex gap-4 border-b border-(--nx-line) px-5 lg:mx-5 lg:mt-0 lg:gap-5 lg:px-0">
        {[...LENSES, ...(map ? [MAP] : [])].map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={lens === id}
            onClick={() => setLens(id)}
            className={cn(
              "relative -mb-px h-11 min-w-11 border-b-2 font-[550]",
              lens === id ? "border-foreground" : "border-transparent text-(--nx-mut) hover:text-foreground",
            )}
          >
            {label}
            {id === "place" && overLimit && (
              <span className="absolute top-2 -right-2 size-1.5 rounded-full bg-(--nx-warn)">
                <span className="sr-only">over a limit</span>
              </span>
            )}
          </button>
        ))}
      </div>
      {lens === "map" && <div className="px-5 pt-1.5">{map}</div>}
      <div className="pt-1.5">
        {rows.map((row, i) => (
          <Fragment key={row.key}>
            {row.section && row.section !== rows[i - 1]?.section && (
              <h3 className="px-5 pt-5 pb-1 text-sm font-[550] text-(--nx-mut)">{row.section}</h3>
            )}
            <ShareBar
              name={row.name}
              pct={shareOf(row.valueUsd)}
              amount={amounts ? money(row.valueUsd) : undefined}
              color={row.color}
              scale={scale}
              mark={row.mark}
              markLabel={row.over ? `over the ${row.markLabel}` : row.markLabel}
              markAmount={amounts && row.mark !== undefined
                ? money(bn(totalValueUsd).times(row.mark).div(100).toNumber())
                : undefined}
              over={row.over}
              onClick={() => setAmounts((on) => !on)}
            />
          </Fragment>
        ))}
        {rows.length < all.length && (
          <button
            type="button"
            onClick={() => setAllStocks(true)}
            className="h-12 w-full px-5 text-left font-[550] text-(--nx-mut) hover:bg-(--nx-soft) active:bg-(--nx-soft) lg:rounded-xl"
          >
            Show all
          </button>
        )}
      </div>
    </section>
  )
}
