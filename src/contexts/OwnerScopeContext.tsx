import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  type ReactNode,
} from "react"
import { useAssetsContext } from "@/contexts/AssetsContext"
import { useHoldingsContext } from "@/contexts/HoldingsContext"
import { useInterestContext } from "@/contexts/InterestContext"
import { usePlatformsContext } from "@/contexts/PlatformsContext"
import { useSnapshotsContext } from "@/contexts/SnapshotsContext"
import { useTransactionData } from "@/contexts/TransactionDataContext"
import { useOwners } from "@/contexts/OwnersContext"
import { HANE_VIEW } from "@/lib/constants/owners"
import {
  assetGroupingByTicker,
  deriveOwnerIntraday,
  deriveOwnerSnapshots,
  filterByPlatformIds,
  platformLabel as labelFor,
  platformsInScope,
  type OwnedPlatform,
  type OwnerView,
} from "@/lib/owners"
import type { HoldingWithDetails } from "@/lib/queries/holdings"
import type {
  IntradaySnapshot,
  InterestPosition,
  Owner,
  Platform,
  Snapshot,
  Transaction,
} from "@/types/database"

export interface OwnerScope {
  /** The view in force (the household view or an owner id). */
  view: OwnerView
  setView: (view: OwnerView) => void
  /** True while a remembered owner view cannot be resolved yet (owners or
   *  platforms still loading). Gate owner-view figures on it so the
   *  household figures (or zeros) do not flash first. Always false when the
   *  remembered view is the household view. */
  loading: boolean
  /** True in the household view — and always with fewer than two owners. */
  isHane: boolean
  /** Owner views exist (2+ owners): only then show a selector. */
  hasOwnerViews: boolean
  owners: Owner[]
  /** The owner of the current view; null in the household view. */
  currentOwner: Owner | null
  /** Platforms in scope (household view: the raw array). */
  platforms: Platform[]
  platformIds: ReadonlySet<string>
  /** Platform NAMES in scope — the key of snapshot by_platform / by_asset. */
  platformNames: ReadonlySet<string>
  /** Display label for a platform in the current view. Never use as a key. */
  platformLabel: (platform: OwnedPlatform) => string
  /** Same, by platform name (snapshot breakdowns are keyed by name);
   *  an unknown name comes back unchanged. */
  platformLabelByName: (name: string) => string
  /** Same, by platform id; an unknown id comes back unchanged. */
  platformLabelById: (id: string) => string
  holdings: HoldingWithDetails[]
  transactions: Transaction[]
  /** Daily snapshots; in an owner view derived from each row's by_asset. */
  snapshots: Snapshot[]
  /** Intraday points; in an owner view only rows carrying by_platform. */
  intradaySnapshots: IntradaySnapshot[]
  /** All interest positions (open and closed) on in-scope platforms. */
  interestPositions: InterestPosition[]
}

const OwnerScopeContext = createContext<OwnerScope | null>(null)

/**
 * The owner view applied to the shared data (Component 22). The shared
 * providers stay unfiltered — raw data is still needed by the snapshot
 * writer, balance checks, the platform delete guard, imports and the
 * household-only pages. In the household view (or with fewer than two
 * owners) every array is the provider's own reference, unchanged, so that
 * view is exactly today's app. Mounted inside every provider it reads.
 */
export function OwnerScopeProvider({ children }: { children: ReactNode }) {
  const {
    owners,
    view,
    setView,
    hasOwnerViews,
    storedView,
    loading: ownersLoading,
  } = useOwners()
  const { platforms, loading: platformsLoading } = usePlatformsContext()
  const { assets } = useAssetsContext()
  const { holdings } = useHoldingsContext()
  const { transactions } = useTransactionData()
  const { snapshots, intradaySnapshots } = useSnapshotsContext()
  const { positions } = useInterestContext()

  const isHane = view === HANE_VIEW
  const loading = storedView !== HANE_VIEW && (ownersLoading || platformsLoading)

  const scopedPlatforms = useMemo(
    () => platformsInScope(platforms, view, owners),
    [platforms, view, owners],
  )
  const platformIds = useMemo(
    () => new Set(scopedPlatforms.map((p) => p.id)),
    [scopedPlatforms],
  )
  const platformNames = useMemo(
    () => new Set(scopedPlatforms.map((p) => p.name)),
    [scopedPlatforms],
  )

  const scopedHoldings = useMemo(
    () => (isHane ? holdings : filterByPlatformIds(holdings, platformIds)),
    [isHane, holdings, platformIds],
  )
  const scopedTransactions = useMemo(
    () => (isHane ? transactions : filterByPlatformIds(transactions, platformIds)),
    [isHane, transactions, platformIds],
  )
  const scopedPositions = useMemo(
    () => (isHane ? positions : filterByPlatformIds(positions, platformIds)),
    [isHane, positions, platformIds],
  )
  const groupingByTicker = useMemo(
    () => (isHane ? null : assetGroupingByTicker(assets)),
    [isHane, assets],
  )
  const scopedSnapshots = useMemo(
    () =>
      isHane || !groupingByTicker
        ? snapshots
        : deriveOwnerSnapshots(snapshots, platformNames, groupingByTicker),
    [isHane, snapshots, platformNames, groupingByTicker],
  )
  const scopedIntraday = useMemo(
    () => (isHane ? intradaySnapshots : deriveOwnerIntraday(intradaySnapshots, platformNames)),
    [isHane, intradaySnapshots, platformNames],
  )

  const platformLabel = useCallback(
    (p: OwnedPlatform) => labelFor(p, view, owners),
    [view, owners],
  )
  const byName = useMemo(() => new Map(platforms.map((p) => [p.name, p])), [platforms])
  const byId = useMemo(() => new Map(platforms.map((p) => [p.id, p])), [platforms])
  const platformLabelByName = useCallback(
    (name: string) => {
      const p = byName.get(name)
      return p ? labelFor(p, view, owners) : name
    },
    [byName, view, owners],
  )
  const platformLabelById = useCallback(
    (id: string) => {
      const p = byId.get(id)
      return p ? labelFor(p, view, owners) : id
    },
    [byId, view, owners],
  )

  const currentOwner = useMemo(
    () => (isHane ? null : owners.find((o) => o.id === view) ?? null),
    [isHane, owners, view],
  )

  const value = useMemo<OwnerScope>(
    () => ({
      view,
      setView,
      loading,
      isHane,
      hasOwnerViews,
      owners,
      currentOwner,
      platforms: scopedPlatforms,
      platformIds,
      platformNames,
      platformLabel,
      platformLabelByName,
      platformLabelById,
      holdings: scopedHoldings,
      transactions: scopedTransactions,
      snapshots: scopedSnapshots,
      intradaySnapshots: scopedIntraday,
      interestPositions: scopedPositions,
    }),
    [
      view,
      setView,
      loading,
      isHane,
      hasOwnerViews,
      owners,
      currentOwner,
      scopedPlatforms,
      platformIds,
      platformNames,
      platformLabel,
      platformLabelByName,
      platformLabelById,
      scopedHoldings,
      scopedTransactions,
      scopedSnapshots,
      scopedIntraday,
      scopedPositions,
    ],
  )

  return <OwnerScopeContext.Provider value={value}>{children}</OwnerScopeContext.Provider>
}

/** The current owner view and the data scoped to it. */
export function useOwnerScope(): OwnerScope {
  const v = useContext(OwnerScopeContext)
  if (!v) throw new Error("useOwnerScope must be used inside OwnerScopeProvider")
  return v
}
