import { useCallback, useMemo } from "react"
import { homeDayIso } from "@/lib/config"
import { useAssets } from "@/hooks/useAssets"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useOwnerScope } from "@/contexts/OwnerScopeContext"
import { useOwners } from "@/contexts/OwnersContext"
import { usePlatformsContext } from "@/contexts/PlatformsContext"
import {
  foreignIncomeEntries,
  foreignIncomeFingerprint,
  foreignIncomePayerAssetId,
  foreignDeclarableAssetIds,
  type ForeignIncomeEntry,
} from "@/lib/pnl/foreign-income"
import {
  foreignIncomeByOwner,
  foreignIncomeThresholdStatus,
  type OwnerForeignIncome,
} from "@/lib/foreign-income-reconciliation"
import { foreignIncomeDeclarationThresholdTry } from "@/lib/constants/tax"

export interface ForeignIncomeYear {
  /** Foreign, non-withheld dividend+interest, converted to TRY. */
  ytdTry: number
  threshold: number | null
  year: number
  pct: number | null
  crossed: boolean
  entries: ForeignIncomeEntry[]
  fingerprint: string
  availableYears: number[]
  loading: boolean
  error: string | null
  retry: () => Promise<void>
}

/**
 * The year's foreign income on the transactions of the current owner view
 * (Component 22): one owner's payments in an owner view, everything in the
 * household view and with fewer than two owners. `loading` also covers the
 * owners list, so a remembered owner view never flashes household figures.
 */
export function useForeignIncomeForYear(year: number): ForeignIncomeYear {
  const {
    assets,
    loading: assetsLoading,
    error: assetsError,
    refetch: refetchAssets,
  } = useAssets()
  const {
    rates,
    loading: txLoading,
    error: txError,
    refresh: refreshTransactions,
  } = useTransactionData()
  const { transactions, loading: scopeLoading } = useOwnerScope()
  const { loading: ownersLoading } = useOwners()
  const threshold = foreignIncomeDeclarationThresholdTry(year)
  const currentYear = Number(homeDayIso().slice(0, 4))

  const retry = useCallback(async () => {
    await Promise.all([refetchAssets(), refreshTransactions()])
  }, [refetchAssets, refreshTransactions])

  return useMemo(() => {
    const declarable = foreignDeclarableAssetIds(assets)
    const entries = foreignIncomeEntries(transactions, rates, year, declarable)
    const availableYears = [
      ...new Set([
        currentYear,
        currentYear - 1,
        ...transactions
          .filter(
            (transaction) =>
              (transaction.type === "dividend" ||
                transaction.type === "interest") &&
              declarable.has(foreignIncomePayerAssetId(transaction)),
          )
          .map((transaction) => Number(transaction.date.slice(0, 4)))
          .filter(Number.isFinite),
      ]),
    ].sort((a, b) => b - a)

    const needsRates = entries.some(
      ({ transaction }) => transaction.price_currency.toUpperCase() !== "TRY",
    )
    const missingRates = needsRates && rates.length === 0
    const error =
      assetsError ??
      txError ??
      (missingRates
        ? "Exchange rates are unavailable, so the TRY total cannot be verified."
        : null)

    return {
      ...foreignIncomeThresholdStatus(entries, threshold),
      threshold,
      year,
      entries,
      fingerprint: foreignIncomeFingerprint(entries),
      availableYears,
      loading: assetsLoading || txLoading || scopeLoading || ownersLoading,
      error,
      retry,
    }
  }, [
    assets,
    transactions,
    rates,
    year,
    threshold,
    currentYear,
    assetsLoading,
    txLoading,
    scopeLoading,
    ownersLoading,
    assetsError,
    txError,
    retry,
  ])
}

/** Dashboard convenience wrapper for the current tax year. */
export function useForeignIncomeYtd(): ForeignIncomeYear {
  const year = Number(homeDayIso().slice(0, 4))
  return useForeignIncomeForYear(year)
}

/**
 * Each owner's standing against the threshold for a year, from the full
 * (unscoped) data. Null unless the household view is showing two or more
 * owners — the only case where one total cannot speak for a person.
 */
export function useForeignIncomeByOwner(year: number): OwnerForeignIncome[] | null {
  const { assets } = useAssets()
  const { transactions, rates } = useTransactionData()
  const { platforms } = usePlatformsContext()
  const { isHane, hasOwnerViews, owners } = useOwnerScope()
  const threshold = foreignIncomeDeclarationThresholdTry(year)

  return useMemo(() => {
    if (!isHane || !hasOwnerViews) return null
    return foreignIncomeByOwner({
      owners,
      platforms,
      transactions,
      rates,
      year,
      declarableAssetIds: foreignDeclarableAssetIds(assets),
      threshold,
    })
  }, [isHane, hasOwnerViews, owners, platforms, transactions, rates, year, assets, threshold])
}
