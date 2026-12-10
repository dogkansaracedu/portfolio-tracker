import { HANE_LABEL, HANE_VIEW } from "@/lib/constants/owners"
import {
  assetGroupingByTicker,
  deriveOwnerSnapshots,
  filterByPlatformIds,
  hasOwnerViews,
  ownerOfPlatform,
  platformLabel,
  platformsInScope,
  resolveOwnerView,
  type OwnerView,
} from "@/lib/owners"
import { resolvePlatform, type PlatformMatch } from "@/lib/transactions/importRows"
import type { Owner, Platform } from "@/types/database"
import type { PortfolioData } from "./portfolioSummary"

/** The connector's owner view for one tool call (Component 21/22): the same
 *  scoping and labels as the app's owner view. */
export interface ConnectorScope {
  view: OwnerView
  /** The user has owner views (2+ owners); without, every view is household. */
  ownerViews: boolean
  /** The view's name as the user knows it: "Hane" or the owner's name. */
  viewName: string
  /** Platforms in scope (household: all). */
  platforms: Platform[]
  platformIds: ReadonlySet<string>
  /** The label a platform is shown with in this view; an unknown id → null. */
  label: (platformId: string) => string | null
  /** Resolve a platform reference within the view's platforms. */
  resolvePlatform: (raw: string) => PlatformMatch
  /** The engine's inputs restricted to the view (household: unchanged). */
  scopeData: (data: PortfolioData) => PortfolioData
}

/** Owners as the connector lists them. */
export function describeOwners(owners: readonly Owner[]) {
  return owners.map((o) => ({ name: o.name, short_label: o.short_label }))
}

/**
 * The view an `owner` argument names: omitted, empty or "Hane" → household;
 * otherwise an owner's name or short label, case-insensitive. Unknown or
 * ambiguous → an error (never a silent fall back to the household).
 */
export function resolveOwnerArg(
  arg: string | undefined,
  owners: readonly Owner[],
): { view: OwnerView; error: null } | { view: null; error: string } {
  const key = arg?.trim().toLowerCase() ?? ""
  if (!key || key === HANE_VIEW || key === HANE_LABEL.toLowerCase()) return { view: HANE_VIEW, error: null }
  const hits = owners.filter((o) => o.name.toLowerCase() === key || o.short_label.toLowerCase() === key)
  if (hits.length === 1) return { view: resolveOwnerView(hits[0].id, owners), error: null }
  const known = owners.map((o) => `${o.name} (${o.short_label})`).join(", ")
  return {
    view: null,
    error: hits.length
      ? `Owner "${arg}" is ambiguous: ${hits.map((o) => o.name).join(", ")}`
      : known
        ? `Unknown owner "${arg}". Owners: ${known}; omit for ${HANE_LABEL} (everyone).`
        : `Unknown owner "${arg}": no owners are set up; omit the owner.`,
  }
}

/** The scope of a view from {@link resolveOwnerArg} (kept apart so the
 *  bundled, type-erased API has no union to narrow). */
export function connectorScope(
  platforms: Platform[],
  owners: Owner[],
  view: OwnerView,
): ConnectorScope {
  const isHane = view === HANE_VIEW
  const inScope = platformsInScope(platforms, view, owners)
  const platformIds = new Set(inScope.map((p) => p.id))
  const platformNames = new Set(inScope.map((p) => p.name))
  const byId = new Map(platforms.map((p) => [p.id, p]))

  return {
    view,
    ownerViews: hasOwnerViews(owners),
    viewName: isHane ? HANE_LABEL : (owners.find((o) => o.id === view)?.name ?? HANE_LABEL),
    platforms: inScope,
    platformIds,
    label: (id) => {
      const p = byId.get(id)
      return p ? platformLabel(p, view, owners) : null
    },
    resolvePlatform: (raw) => resolvePlatform(raw, inScope, owners),
    scopeData: (data) =>
      isHane
        ? data
        : {
            ...data,
            holdings: filterByPlatformIds(data.holdings, platformIds),
            transactions: filterByPlatformIds(data.transactions, platformIds),
            snapshots: deriveOwnerSnapshots(data.snapshots, platformNames, assetGroupingByTicker(data.assets)),
          },
  }
}

/** Owner of a platform by name, for a new transaction's dry-run row (the
 *  owner is the platform's; nothing extra is stored). */
export function ownerNameOf(platform: Platform | undefined, owners: readonly Owner[]): string | null {
  if (!platform || !hasOwnerViews(owners)) return null
  return ownerOfPlatform(platform, owners)?.name ?? null
}
