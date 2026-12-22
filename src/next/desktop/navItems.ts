import { ArrowLeftRight, BookOpen, ChartPie, ChartSpline, House, type LucideIcon } from "lucide-react"
import { secondaryNavItems } from "@/lib/constants/navigation"

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** Other words the search finds it by. */
  words?: string
  /** Opens the page after "g". */
  key?: string
}

/** The owner types in Turkish or English. */
const WORDS: Record<string, string> = {
  "/watchlist": "takip listesi",
  "/retirement": "emeklilik",
  "/budget": "bütçe",
  "/campaigns": "kampanyalar",
  "/foreign-income": "yurt dışı gelir vergi tax",
  "/vehicle": "araç araba car",
  "/settings": "ayarlar",
}

export const MAIN: NavItem[] = [
  { to: "/", label: "Home", icon: House, key: "h", words: "ana sayfa dashboard" },
  { to: "/portfolio", label: "Portfolio", icon: ChartPie, key: "p", words: "portföy varlıklar assets" },
  { to: "/performance", label: "Performance", icon: ChartSpline, key: "r", words: "performans getiri twr mwr return" },
  { to: "/transactions", label: "Activity", icon: ArrowLeftRight, key: "a", words: "işlemler transactions" },
]
export const REST: NavItem[] = [
  ...secondaryNavItems.map((item) => ({ ...item, words: WORDS[item.to] })),
  { to: "/glossary", label: "Glossary", icon: BookOpen, words: "sözlük twr mwr" },
]
