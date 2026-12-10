import {
  HANE_VIEW,
  MIN_OWNERS_FOR_VIEWS,
  OWNER_LABEL_SEPARATOR,
} from "@/lib/constants/owners"
import type { Owner, Platform } from "@/types/database"

/** The household view, or one owner's id. */
export type OwnerView = typeof HANE_VIEW | (string & {})

/** The platform fields labels and scoping read. */
export type OwnedPlatform = Pick<Platform, "id" | "name"> &
  Partial<Pick<Platform, "owner_id" | "display_name">>

/** Owner views (and the selector) exist only with 2+ owners. */
export function hasOwnerViews(owners: readonly Owner[]): boolean {
  return owners.length >= MIN_OWNERS_FOR_VIEWS
}

/**
 * The view actually in force. Falls back to the household view when there
 * are fewer than two owners or the stored owner no longer exists. Derived
 * only — never written back, so a stored choice survives a load where the
 * owners list is still empty.
 */
export function resolveOwnerView(
  stored: string | null | undefined,
  owners: readonly Owner[],
): OwnerView {
  if (!hasOwnerViews(owners) || !stored || stored === HANE_VIEW) return HANE_VIEW
  return owners.some((o) => o.id === stored) ? stored : HANE_VIEW
}

/** The owner a platform belongs to, or null when unassigned / unknown id
 *  (a just-deleted owner can linger on in-memory platforms). */
export function ownerOfPlatform(
  platform: OwnedPlatform,
  owners: readonly Owner[],
): Owner | null {
  if (!platform.owner_id) return null
  return owners.find((o) => o.id === platform.owner_id) ?? null
}

/**
 * The label a platform is SHOWN with (never a key — keys stay `name`):
 * - fewer than two owners: `name` (today's behaviour)
 * - an owner view: the plain institution name, `display_name ?? name`
 * - the household view, platform with an owner: `${display_name ?? name} · ${short_label}`
 * - the household view, unassigned platform: `name`
 */
export function platformLabel(
  platform: OwnedPlatform,
  view: OwnerView,
  owners: readonly Owner[],
): string {
  if (!hasOwnerViews(owners)) return platform.name
  const plain = platform.display_name || platform.name
  if (view !== HANE_VIEW) return plain
  const owner = ownerOfPlatform(platform, owners)
  return owner ? `${plain}${OWNER_LABEL_SEPARATOR}${owner.short_label}` : platform.name
}

/** Platforms in scope for a view: all of them in the household view (or with
 *  fewer than two owners, same array back); otherwise the owner's own.
 *  Unassigned platforms are household-only. */
export function platformsInScope<P extends OwnedPlatform>(
  platforms: P[],
  view: OwnerView,
  owners: readonly Owner[],
): P[] {
  if (view === HANE_VIEW || !hasOwnerViews(owners)) return platforms
  return platforms.filter((p) => p.owner_id === view)
}

/** Rows whose `platform_id` is in scope (holdings, transactions, interest
 *  positions — anything keyed by platform id). */
export function filterByPlatformIds<T extends { platform_id: string }>(
  rows: T[],
  platformIds: ReadonlySet<string>,
): T[] {
  return rows.filter((r) => platformIds.has(r.platform_id))
}

/**
 * Label for a platform that may sit OUTSIDE the current view — the other leg
 * of a cross-owner transfer, an already-chosen platform in a picker. Inside
 * the view it is the view's label; another owner's (or an unassigned)
 * platform keeps the household label ("Exchange X · B"), so a transfer
 * between two owners' accounts at the same institution never reads
 * "Exchange X → Exchange X".
 */
export function platformLabelAcrossOwners(
  platform: OwnedPlatform,
  view: OwnerView,
  owners: readonly Owner[],
): string {
  const outside = view !== HANE_VIEW && platform.owner_id !== view
  return platformLabel(platform, outside ? HANE_VIEW : view, owners)
}

/** Picker options: the in-scope platforms, plus any already-selected platform
 *  outside the view (editing a cross-owner transfer must not drop its other
 *  side), in the raw list's order. Same array back when nothing is missing. */
export function pickerPlatforms<P extends OwnedPlatform>(
  scoped: P[],
  raw: P[],
  selectedIds: readonly (string | null | undefined)[],
): P[] {
  const inScope = new Set(scoped.map((p) => p.id))
  const extra = new Set(selectedIds.filter((id): id is string => !!id && !inScope.has(id)))
  if (extra.size === 0) return scoped
  return raw.filter((p) => inScope.has(p.id) || extra.has(p.id))
}
