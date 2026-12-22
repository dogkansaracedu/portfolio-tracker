import type BigNumber from "bignumber.js"
import { assetClass } from "@/lib/assetClass"
import { bn } from "@/lib/config"
import { dailyReturnPct } from "@/lib/pnl/daily"
import type { RangeDriver } from "@/lib/pnl/rangeDrivers"
import type { HoldingPnL } from "@/lib/pnl/types"
import { isFlat } from "@/next/lib/format"

export interface MapItem {
  ticker: string
  name: string
  /** What the tile opens: the ticker's largest holding. */
  assetId: string
  cash: boolean
  valueUsd: number
  /** P&L change over the range; null when it cannot be worked out. */
  changeUsd: number | null
  /** That change as a percent; null without a change or without a base. */
  pct: number | null
}

type Holding = Pick<HoldingPnL, "assetId" | "ticker" | "category" | "currentValueUsd">

/** One item per ticker held now, largest first. Merged by ticker because the
 *  drivers are: snapshots know assets by ticker only. */
export function mapItems(
  holdings: readonly Holding[],
  drivers: readonly RangeDriver[],
  assets: readonly { id: string; name: string }[],
): MapItem[] {
  const nameById = new Map(assets.map((a) => [a.id, a.name]))
  const changeByTicker = new Map(drivers.map((d) => [d.ticker, d.changeUsd]))

  const byTicker = new Map<string, { value: BigNumber; largest: Holding }>()
  for (const h of holdings) {
    const seen = byTicker.get(h.ticker)
    byTicker.set(h.ticker, {
      value: bn(seen?.value).plus(h.currentValueUsd),
      largest: seen && seen.largest.currentValueUsd.gte(h.currentValueUsd) ? seen.largest : h,
    })
  }

  return [...byTicker]
    // A balance below zero has no area.
    .filter(([, { value }]) => value.gt(0) && !isFlat(value.toNumber()))
    .map(([ticker, { value, largest }]) => {
      const change = changeByTicker.get(ticker)
      return {
        ticker,
        name: nameById.get(largest.assetId) ?? ticker,
        assetId: largest.assetId,
        cash: assetClass(largest) === "cash",
        valueUsd: value.toNumber(),
        changeUsd: change?.toNumber() ?? null,
        // Base = value without the change = value at the start + net money put
        // in since: the Portfolio page's Today percent, over any range. No
        // percent once more was taken out than that.
        pct: change ? (dailyReturnPct(change, value.minus(change))?.toNumber() ?? null) : null,
      }
    })
    .sort((a, b) => b.valueUsd - a.valueUsd)
}
