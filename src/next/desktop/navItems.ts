import { ArrowLeftRight, BookOpen, ChartPie, ChartSpline, House, type LucideIcon } from "lucide-react"
import { secondaryNavItems } from "@/lib/constants/navigation"

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Opens the page after "g". */
  key?: string
}

export const MAIN: NavItem[] = [
  { to: "/", label: "Home", icon: House, key: "h" },
  { to: "/portfolio", label: "Portfolio", icon: ChartPie, key: "p" },
  { to: "/performance", label: "Performance", icon: ChartSpline, key: "r" },
  { to: "/transactions", label: "Activity", icon: ArrowLeftRight, key: "a" },
]
export const REST: NavItem[] = [
  ...secondaryNavItems,
  { to: "/glossary", label: "Glossary", icon: BookOpen },
]
