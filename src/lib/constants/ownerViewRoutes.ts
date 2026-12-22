import { matchesPath } from "@/lib/constants/navigation"

/**
 * Pages that follow the owner view (Component 22, "What follows the
 * selector"). The selector is shown only on these; every other page
 * (budget, retirement, vehicle, watchlist, campaigns, settings, admin, the
 * More hub) is household and hides it. The dashboard is matched exactly;
 * the rest also cover their sub-paths (asset detail is `/assets/:id`).
 */
export const OWNER_VIEW_ROUTES = [
  "/portfolio",
  "/assets",
  "/transactions",
  "/performance",
  "/foreign-income",
] as const

/** True when the page at `pathname` follows the owner view. */
export function followsOwnerView(pathname: string): boolean {
  return pathname === "/" || OWNER_VIEW_ROUTES.some((to) => matchesPath(pathname, to))
}

/** The selector's accessible name and tooltip ("Owner view: Hane"). */
export const OWNER_VIEW_SELECTOR_LABEL = "Owner view"

/** Owner-view copy shown on pages that follow the view. */
export const OWNER_VIEW_COPY = {
  /** Asset detail: the owner never touched the asset, the household did. */
  holdsNothing: (owner: string) => `${owner} holds nothing in this asset.`,
  showHane: "Show Hane",
  /** Dashboard: the owner has no platforms assigned yet. */
  noPlatforms: (owner: string) => `${owner} has no platforms yet.`,
  assignPlatforms: "Assign in Settings",
  /** The dashboard's plan card ignores the owner view. */
  householdTag: "Household",
} as const
