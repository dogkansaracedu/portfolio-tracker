import type BigNumber from "bignumber.js"
import { BN_ZERO, BN_HUNDRED } from "@/lib/config"
import type { CostLot } from "./types"

/**
 * Held income (GLOSSARY.md#held-income): the cost of the in-kind income lots a
 * holding still holds. Consumed income lots have already left `lots` (FIFO), so
 * they drop out here exactly as realized P&L takes them.
 *
 * - `usd`: Σ remaining amount × the lot's USD unit cost.
 * - `native`: the same in the holding's native currency, or null when the
 *   holding has no native cost (`costBasisNative` null). On a fiat holding the
 *   native cost of one unit is one unit, so it is the units still held.
 */
export function computeHeldIncome(
  lots: CostLot[],
  opts: { hasNativeCost: boolean; fiat: boolean },
): { usd: BigNumber; native: BigNumber | null } {
  let usd = BN_ZERO
  let native = BN_ZERO
  for (const lot of lots) {
    if (!lot.inKindIncome) continue
    usd = usd.plus(lot.amount.times(lot.unitPriceUsd))
    native = native.plus(
      opts.fiat ? lot.amount : lot.amount.times(lot.unitPriceOriginal),
    )
  }
  return { usd, native: opts.hasNativeCost ? native : null }
}

export interface PositionGain {
  /** Paid cost (GLOSSARY.md#paid-cost) = cost basis − held income. */
  paidCostUsd: BigNumber
  /** Gain (GLOSSARY.md#gain) = current value − paid cost. */
  gainUsd: BigNumber
  /** Return on paid cost (GLOSSARY.md#return-on-paid-cost), percent; null when
   *  paid cost ≤ 0 — no meaningful ratio, never a fabricated number. */
  returnOnPaidCostPct: BigNumber | null
}

/** The row's figures from the engine's cost basis, value and held income. */
export function computePositionGain(
  costBasisUsd: BigNumber,
  currentValueUsd: BigNumber,
  heldIncomeUsd: BigNumber,
): PositionGain {
  const paidCostUsd = costBasisUsd.minus(heldIncomeUsd)
  const gainUsd = currentValueUsd.minus(paidCostUsd)
  return {
    paidCostUsd,
    gainUsd,
    returnOnPaidCostPct: paidCostUsd.gt(0)
      ? gainUsd.div(paidCostUsd).times(BN_HUNDRED)
      : null,
  }
}
