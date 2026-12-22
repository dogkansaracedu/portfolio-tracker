import type BigNumber from "bignumber.js"
import { ASSET_CLASSES, assetClass } from "@/lib/assetClass"
import { bn, BN_ZERO } from "@/lib/config"
import { assetNativeCurrency } from "@/lib/constants/assets"
import type { HoldingPnL } from "@/lib/pnl/types"
import { CLASS_STYLE } from "@/next/lib/classStyle"
import { isFlat } from "@/next/lib/format"

export interface Slice {
  key: string
  name: string
  color: string
  valueUsd: number
}

const PLAIN_COLOR = "var(--nx-stock)"

function sumBy(holdings: readonly HoldingPnL[], keyOf: (h: HoldingPnL) => string) {
  const sums = new Map<string, BigNumber>()
  for (const h of holdings) {
    const key = keyOf(h)
    sums.set(key, bn(sums.get(key)).plus(h.currentValueUsd))
  }
  return sums
}

const largestFirst = (slices: Slice[]) => slices.sort((a, b) => b.valueUsd - a.valueUsd)

/** The four classes always; Other only when something is in it. */
export function classSlices(holdings: readonly HoldingPnL[]): Slice[] {
  const sums = sumBy(holdings, assetClass)
  return largestFirst(
    ASSET_CLASSES
      .map((key) => ({ key, ...CLASS_STYLE[key], valueUsd: (sums.get(key) ?? BN_ZERO).toNumber() }))
      .filter((slice) => slice.key !== "other" || !isFlat(slice.valueUsd)),
  )
}

function plainSlices(sums: Map<string, BigNumber>, nameOf: (key: string) => string): Slice[] {
  return largestFirst(
    [...sums]
      .map(([key, usd]) => ({ key, name: nameOf(key), color: PLAIN_COLOR, valueUsd: usd.toNumber() }))
      .filter((slice) => !isFlat(slice.valueUsd)),
  )
}

export const placeSlices = (holdings: readonly HoldingPnL[], labelOf: (platformId: string) => string) =>
  plainSlices(sumBy(holdings, (h) => h.platformId), labelOf)

export const currencySlices = (holdings: readonly HoldingPnL[]) =>
  plainSlices(sumBy(holdings, assetNativeCurrency), (code) => code)
