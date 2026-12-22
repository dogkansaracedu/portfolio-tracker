import {
  PiggyBank,
  Wallet,
  Megaphone,
  FileCheck2,
  Car,
  Settings,
  Binoculars,
} from "lucide-react"
import { CAMPAIGN_COPY } from "@/lib/constants/campaigns"
import { VEHICLE_COPY, VEHICLE_ROUTE } from "@/lib/constants/vehicle"
import { WATCHLIST_COPY, WATCHLIST_ROUTE } from "@/lib/constants/watchlist"

// The pages behind "More" on a phone and in the lower half of the laptop's side
// menu. The main ones are in `src/next/desktop/navItems.ts`.
export const secondaryNavItems = [
  { to: WATCHLIST_ROUTE, label: WATCHLIST_COPY.navLabel, icon: Binoculars },
  { to: "/retirement", label: "Retirement", icon: PiggyBank },
  { to: "/budget", label: "Budget", icon: Wallet },
  { to: "/campaigns", label: CAMPAIGN_COPY.navLabel, icon: Megaphone },
  { to: "/foreign-income", label: "Foreign income", icon: FileCheck2 },
  { to: VEHICLE_ROUTE, label: VEHICLE_COPY.navLabel, icon: Car },
  { to: "/settings", label: "Settings", icon: Settings },
]

// Exact match or a sub-path — "/budget" must not match a future "/budgets".
export const matchesPath = (pathname: string, to: string) =>
  pathname === to || pathname.startsWith(`${to}/`)

// Asset detail is Portfolio's drill-down; it lights the Portfolio entry.
export const isNavItemActive = (pathname: string, to: string) =>
  to === "/"
    ? pathname === "/"
    : matchesPath(pathname, to) ||
      (to === "/portfolio" && matchesPath(pathname, "/assets"))
