import type BigNumber from "bignumber.js"
import { bn, BN_ZERO } from "@/lib/config"
import { ADD_TYPES, SUBTRACT_TYPES } from "@/lib/constants/transaction-types"
import type { TransactionType } from "@/types/database"

/**
 * The one balance rule: what a transaction of `type` and `amount` does to its
 * holding's balance. Every balance computation (the stored recalculation and
 * the add-form projection) goes through this, so the two cannot drift.
 */
export function balanceEffect(
  type: TransactionType,
  amount: number | string,
): BigNumber {
  if (ADD_TYPES.has(type)) return bn(amount)
  if (SUBTRACT_TYPES.has(type)) return bn(amount).negated()
  return BN_ZERO
}

/** The minimum a holding row needs for these checks. */
export interface HoldingBalance {
  asset_id: string
  platform_id: string
  balance: number | string
}

/** One leg's effect on one (asset, platform) holding. */
export interface BalanceChange {
  assetId: string
  platformId: string
  delta: BigNumber
}

export interface ProjectedNegative {
  assetId: string
  platformId: string
  /** The balance the holding would end on. */
  balance: BigNumber
}

/**
 * Which holdings a pending save would push below zero. Deltas on the same
 * holding are netted first (an edit reverses its old legs and applies the new
 * ones). Only holdings this save takes value *out of* are reported: a holding
 * that is already negative and that the save leaves alone or tops up is not
 * this save's doing.
 */
export function projectNegativeBalances(
  holdings: HoldingBalance[],
  changes: BalanceChange[],
): ProjectedNegative[] {
  const net = new Map<string, BalanceChange>()
  for (const c of changes) {
    const key = `${c.assetId}::${c.platformId}`
    const prev = net.get(key)
    net.set(key, prev ? { ...prev, delta: prev.delta.plus(c.delta) } : c)
  }

  const out: ProjectedNegative[] = []
  for (const { assetId, platformId, delta } of net.values()) {
    if (!delta.lt(0)) continue
    const current = holdings.find(
      (h) => h.asset_id === assetId && h.platform_id === platformId,
    )
    const after = bn(current?.balance ?? 0).plus(delta)
    if (after.lt(0)) out.push({ assetId, platformId, balance: after })
  }
  return out
}

/** Holdings whose balance is below zero right now. */
export function negativeHoldings<T extends HoldingBalance>(holdings: T[]): T[] {
  return holdings.filter((h) => bn(h.balance).lt(0))
}
