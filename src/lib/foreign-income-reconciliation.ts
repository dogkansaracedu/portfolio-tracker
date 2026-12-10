import BigNumber from "bignumber.js"
import { BN_ZERO, bn } from "@/lib/config"
import {
  filterByPlatformIds,
  platformsInScope,
  type OwnedPlatform,
} from "@/lib/owners"
import {
  foreignIncomeEntries,
  type ForeignIncomeEntry,
} from "@/lib/pnl/foreign-income"
import type {
  ExchangeRate,
  ForeignIncomeReconciliation,
  Owner,
  Transaction,
} from "@/types/database"

const CENT_TOLERANCE = new BigNumber(0.01)

export type ForeignIncomeReconciliationStatus =
  | "not-started"
  | "matched"
  | "difference"
  | "stale"

export interface ForeignIncomeReconciliationState {
  status: ForeignIncomeReconciliationStatus
  /** Verified/statement amount minus the app's current recorded amount. */
  differenceTry: BigNumber
}

/**
 * Derive the audit status from the saved checkpoint and the current transaction
 * fold. A checkpoint becomes stale whenever the underlying total changes,
 * even if that change happens to land on the verified total: the owner still
 * needs to acknowledge the new transaction set.
 */
export function foreignIncomeReconciliationState(
  reconciliation: ForeignIncomeReconciliation | null,
  currentRecordedTry: BigNumber.Value,
  currentFingerprint: string,
): ForeignIncomeReconciliationState {
  const current = bn(currentRecordedTry)
  if (!reconciliation) {
    return { status: "not-started", differenceTry: bn(0) }
  }

  const differenceTry = bn(reconciliation.statement_amount_try).minus(current)
  const recordedChanged =
    reconciliation.recorded_fingerprint !== currentFingerprint ||
    bn(reconciliation.recorded_amount_try)
      .minus(current)
      .abs()
      .gte(CENT_TOLERANCE)

  if (recordedChanged) return { status: "stale", differenceTry }
  return {
    status: differenceTry.abs().lt(CENT_TOLERANCE) ? "matched" : "difference",
    differenceTry,
  }
}

/** Where a year's foreign income stands against the legal threshold. */
export interface ForeignIncomeThresholdStatus {
  ytdTry: number
  /** Share of the threshold in percent; null when no threshold is configured. */
  pct: number | null
  crossed: boolean
}

export function foreignIncomeThresholdStatus(
  entries: ForeignIncomeEntry[],
  threshold: number | null,
): ForeignIncomeThresholdStatus {
  const ytdTry = entries
    .reduce((sum, entry) => sum.plus(entry.amountTry), BN_ZERO)
    .toNumber()
  return {
    ytdTry,
    pct: threshold && threshold > 0 ? (ytdTry / threshold) * 100 : null,
    crossed: threshold !== null && ytdTry > threshold,
  }
}

export interface OwnerForeignIncome extends ForeignIncomeThresholdStatus {
  owner: Owner
}

/**
 * The threshold is per person (Component 22): evaluate each owner on the
 * payments booked on that owner's platforms. Payments on unassigned platforms
 * belong to nobody and count for no owner. Sorted by total, highest first, so
 * the first entry is the owner closest to (or furthest over) the threshold.
 * Meant for two or more owners: below that, scoping gives one owner every
 * platform.
 */
export function foreignIncomeByOwner(input: {
  owners: readonly Owner[]
  platforms: OwnedPlatform[]
  transactions: Transaction[]
  rates: ExchangeRate[]
  year: number
  declarableAssetIds: Set<string>
  threshold: number | null
}): OwnerForeignIncome[] {
  return input.owners
    .map((owner) => {
      const ids = new Set(
        platformsInScope(input.platforms, owner.id, input.owners).map((p) => p.id),
      )
      const entries = foreignIncomeEntries(
        filterByPlatformIds(input.transactions, ids),
        input.rates,
        input.year,
        input.declarableAssetIds,
      )
      return { owner, ...foreignIncomeThresholdStatus(entries, input.threshold) }
    })
    .sort((a, b) => b.ytdTry - a.ytdTry)
}
