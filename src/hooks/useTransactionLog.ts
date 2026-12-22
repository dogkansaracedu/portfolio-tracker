import { useEffect, useMemo, useRef } from "react"
import { useSearchParams } from "react-router"
import { useTransactions } from "@/hooks/useTransactions"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { filterByPlatformIds } from "@/lib/owners"
import { normalizeToUsd } from "@/lib/pnl/currency"
import {
  collapseLinkedTransferIns,
  dropCashLegs,
  hideInterestRows,
  matchesAnyFilterType,
  transferPairParentIds,
} from "@/components/transactions/transactionRowModel"
import type { TransactionFilterType } from "@/lib/constants/transaction-types"
import type { TransactionWithDetails } from "@/lib/queries/transactions"

export interface TransactionLogFilters {
  dateFrom?: string
  dateTo?: string
  assetId?: string
  platformId?: string
  types?: TransactionFilterType[]
  /** Interest rows are hidden unless this is set (or Interest is a chosen type). */
  showInterest?: boolean
}

/** The date-range presets the filter bar offers. */
export type DatePreset = "7d" | "30d" | "year" | "all"

export interface TransactionLogSummary {
  count: number
  totalBuyVolume: number
  totalSellVolume: number
}

/** ISO date (YYYY-MM-DD) for Jan 1 of the current year — the start of the "This Year" range. */
export function thisYearStartISO(): string {
  return `${new Date().getFullYear()}-01-01`
}

export interface TransactionLogScope {
  /**
   * Locks the log to one asset (the Asset detail page). The asset comes from the
   * caller, never from the URL; the default window is the whole history; and the
   * trades' auto-generated cash legs are left out, as everywhere on that page.
   */
  assetId?: string
  /** Start with the whole history instead of the current year. */
  allTime?: boolean
}

/**
 * Filters applied on a fresh visit: the current year on the full log, the whole
 * history when the caller asks for it or scopes the log to one asset (its list
 * was always complete).
 */
function defaultFilters(allTime = false): TransactionLogFilters {
  return allTime ? {} : { dateFrom: thisYearStartISO() }
}

function filtersFromParams(params: URLSearchParams): TransactionLogFilters {
  const types = params.getAll("types") as TransactionFilterType[]
  return {
    dateFrom: params.get("dateFrom") ?? undefined,
    dateTo: params.get("dateTo") ?? undefined,
    assetId: params.get("assetId") ?? undefined,
    platformId: params.get("platformId") ?? undefined,
    types: types.length > 0 ? types : undefined,
    showInterest: params.get("showInterest") === "1" || undefined,
  }
}

function filtersToParams(filters: TransactionLogFilters): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom)
  if (filters.dateTo) params.set("dateTo", filters.dateTo)
  if (filters.assetId) params.set("assetId", filters.assetId)
  if (filters.platformId) params.set("platformId", filters.platformId)
  filters.types?.forEach((t) => params.append("types", t))
  if (filters.showInterest) params.set("showInterest", "1")
  return params
}

export function useTransactionLog(scope?: TransactionLogScope) {
  const [searchParams, setSearchParams] = useSearchParams()
  const scopedAssetId = scope?.assetId
  const allTime = Boolean(scope?.allTime || scopedAssetId)

  // On the first visit with no filters in the URL, default to the current year
  // so we don't load the entire history (a scoped log defaults to all time). The ref guard ensures this applies
  // once per mount, so explicitly choosing "All Time" (which also clears the
  // params) doesn't bounce straight back to this year.
  const initialized = useRef(false)

  // Apply the default window *synchronously* on the first render with an empty
  // URL, so the first (and only) server fetch already carries `dateFrom`.
  // Seeding it via the effect below alone would fire an unfiltered full-history
  // fetch first, then refetch once the param lands — two requests for one view.
  const {
    isHane,
    platformIds: ownerPlatformIds,
    loading: ownerScopeLoading,
  } = useOwnerScope()

  const filters = useMemo(() => {
    const fromParams = filtersFromParams(searchParams)
    // A scoped log's asset is fixed by the caller; an assetId in the URL is ignored.
    if (scopedAssetId) fromParams.assetId = undefined
    // A platform outside the owner view (a link kept across a view switch)
    // counts as no platform filter — never an empty list under "All platforms".
    if (fromParams.platformId && !isHane && !ownerPlatformIds.has(fromParams.platformId)) {
      fromParams.platformId = undefined
    }
    // eslint-disable-next-line react-hooks/refs -- deliberate: state would add the second fetch this avoids
    if (!initialized.current && searchParams.toString() === "") {
      return { ...fromParams, ...defaultFilters(allTime) }
    }
    return fromParams
  }, [searchParams, scopedAssetId, allTime, isHane, ownerPlatformIds])
  const setFilters = (next: TransactionLogFilters) =>
    setSearchParams(filtersToParams(next), { replace: true })
  const { rates, transactions: allTransactions } = useTransactionData()

  // Mirror the synchronous default into the URL so filters stay shareable and
  // survive reload. By the time this runs, `filters` already carries the
  // default, so the param write produces the same `serverFilters` and triggers
  // no extra fetch.
  useEffect(() => {
    if (initialized.current) return
    initialized.current = true
    if (searchParams.toString() === "" && !allTime) {
      setSearchParams(filtersToParams(defaultFilters()), { replace: true })
    }
  }, [searchParams, setSearchParams, allTime])

  // Pass date, asset, and platform filters to the server query
  const serverAssetId = scopedAssetId ?? filters.assetId
  const serverFilters = useMemo(
    () => ({
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      assetId: serverAssetId,
      platformId: filters.platformId,
    }),
    [filters.dateFrom, filters.dateTo, serverAssetId, filters.platformId],
  )

  const {
    transactions: fetchedTransactions,
    loading: fetchLoading,
    error,
    refetch,
  } = useTransactions(serverFilters)
  // The owner view (Component 22): only rows on the view's platforms. The
  // fetch is paged to the end, so filtering here never shortens a page.
  const rawTransactions = useMemo(
    () =>
      isHane ? fetchedTransactions : filterByPlatformIds(fetchedTransactions, ownerPlatformIds),
    [isHane, fetchedTransactions, ownerPlatformIds],
  )
  const loading = fetchLoading || ownerScopeLoading

  // Which transfer_outs own a transfer_in child, derived from the *global*
  // history rather than the fetched slice — a date or platform filter can drop
  // the other side of a pair, and "is this an internal transfer?" must not
  // change with the filter set. No extra request: the SoT is already loaded.
  const pairParentIds = useMemo(
    () => transferPairParentIds(allTransactions),
    [allTransactions],
  )

  // Client-side filtering on the *derived* transaction type (Transfer matches a
  // linked pair; Deposit/Withdrawal only the lone ones), then transfer-pair
  // collapse: a linked transfer_in whose transfer_out parent is visible in the
  // same filtered list is folded into the parent's combined "A → B" row. When
  // the parent is filtered out (e.g. the platform filter matches only the
  // destination side), the transfer_in stays as its own row.
  // Daily interest rows are then hidden (display only) unless the user turned
  // them on or picked the Interest chip.
  const { transactions, hiddenInterestCount } = useMemo(() => {
    let result: TransactionWithDetails[] = scopedAssetId
      ? dropCashLegs(rawTransactions)
      : rawTransactions

    if (filters.types && filters.types.length > 0) {
      result = result.filter((tx) =>
        matchesAnyFilterType(tx, filters.types!, pairParentIds),
      )
    }

    const { rows, hiddenCount } = hideInterestRows(
      result,
      filters.showInterest ?? false,
      filters.types,
    )
    return {
      transactions: collapseLinkedTransferIns(rows),
      hiddenInterestCount: hiddenCount,
    }
  }, [
    rawTransactions,
    filters.types,
    filters.showInterest,
    pairParentIds,
    scopedAssetId,
  ])

  const summary = useMemo<TransactionLogSummary>(() => {
    let totalBuyVolume = 0
    let totalSellVolume = 0

    for (const tx of transactions) {
      const costUsd = normalizeToUsd(
        tx.total_cost,
        tx.price_currency,
        tx.date,
        rates,
      ).toNumber()
      if (tx.type === "buy") {
        totalBuyVolume += costUsd
      } else if (tx.type === "sell") {
        totalSellVolume += costUsd
      }
    }

    return {
      count: transactions.length,
      totalBuyVolume,
      totalSellVolume,
    }
  }, [transactions, rates])

  return {
    transactions,
    loading,
    error,
    filters,
    setFilters,
    summary,
    hiddenInterestCount,
    refetch,
    /** The window a fresh visit starts with — the filter bar doesn't count it. */
    defaultDatePreset: (allTime ? "all" : "year") as DatePreset,
    /** Whether anything (default window included) narrows the list. */
    filtered: Boolean(
      filters.dateFrom ||
        filters.dateTo ||
        filters.platformId ||
        filters.types?.length ||
        (!scopedAssetId && filters.assetId),
    ),
  }
}
