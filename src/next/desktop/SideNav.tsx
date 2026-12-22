import type { ReactNode } from "react"
import { Link, useLocation } from "react-router"
import {
  ArrowLeftRight, BookOpen, ChartPie, ChartSpline, Eye, EyeOff, House, LayoutDashboard, LogOut, Moon,
  Plus, RefreshCw, Sun, type LucideIcon,
} from "lucide-react"
import BuildBadge from "@/components/common/BuildBadge"
import Logo from "@/components/common/Logo"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTheme } from "@/contexts/ThemeContext"
import { useAuth } from "@/hooks/useAuth"
import { usePrices } from "@/hooks/usePrices"
import { formatTimeAgo } from "@/lib/age"
import { isNavItemActive, secondaryNavItems } from "@/lib/constants/navigation"
import { LOOK_COPY, setLook } from "@/lib/look"
import { OwnerMenu } from "@/next/components/OwnerMenu"
import { cn } from "@/lib/utils"

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

const MAIN: NavItem[] = [
  { to: "/", label: "Home", icon: House },
  { to: "/portfolio", label: "Portfolio", icon: ChartPie },
  { to: "/performance", label: "Performance", icon: ChartSpline },
  { to: "/transactions", label: "Activity", icon: ArrowLeftRight },
]
const REST: NavItem[] = [
  ...secondaryNavItems,
  { to: "/glossary", label: "Glossary", icon: BookOpen },
]

/** The laptop's menu: every page one click away, the switches at its foot. */
export function SideNav({ onAdd }: { onAdd: () => void }) {
  return (
    <aside className="flex w-58 shrink-0 flex-col border-r border-(--nx-line)">
      <div className="flex h-18 shrink-0 items-center gap-2.5 px-5">
        <Logo size={26} />
        <OwnerMenu fallback="Portfolio" />
      </div>
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={onAdd}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-foreground font-semibold text-background"
        >
          <Plus aria-hidden className="size-5" />
          Add
        </button>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {MAIN.map((item) => <Item key={item.to} {...item} />)}
        <hr className="mx-3 my-2.5 border-(--nx-line)" />
        {REST.map((item) => <Item key={item.to} {...item} quiet />)}
      </nav>
      <Foot />
    </aside>
  )
}

function Item({ to, label, icon: Icon, quiet = false }: NavItem & { quiet?: boolean }) {
  const { pathname } = useLocation()
  const active = isNavItemActive(pathname, to)
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-xl px-3 [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:stroke-[1.8]",
        quiet ? "h-9 text-sm font-medium" : "h-10.5 font-[550]",
        active ? "bg-(--nx-soft)" : "text-(--nx-mut) hover:text-foreground",
      )}
    >
      <Icon aria-hidden />
      <span className="truncate">{label}</span>
    </Link>
  )
}

function Foot() {
  const { theme, toggleTheme } = useTheme()
  const { signOut } = useAuth()
  const { obfuscated, toggleObfuscated } = useDisplayCurrency()
  const { lastUpdated, refreshing, refreshPrices } = usePrices()
  const refreshLabel = lastUpdated ? `Refresh prices, ${formatTimeAgo(lastUpdated)}` : "Refresh prices"
  return (
    <div className="shrink-0 border-t border-(--nx-line) px-3 pt-2 pb-3">
      <div className="flex justify-between">
        <FootButton label="Hide amounts" pressed={obfuscated} onClick={toggleObfuscated}>
          {obfuscated ? <EyeOff /> : <Eye />}
        </FootButton>
        <FootButton label={refreshLabel} onClick={refreshPrices}>
          <RefreshCw className={cn(refreshing && "animate-spin motion-reduce:animate-none")} />
        </FootButton>
        <FootButton label={theme === "dark" ? "Light" : "Dark"} onClick={toggleTheme}>
          {theme === "dark" ? <Sun /> : <Moon />}
        </FootButton>
        <FootButton label={LOOK_COPY.backToClassic} onClick={() => setLook("classic")}>
          <LayoutDashboard />
        </FootButton>
        <FootButton label="Sign out" onClick={signOut}><LogOut /></FootButton>
      </div>
      <div className="px-2.5 pt-2"><BuildBadge /></div>
    </div>
  )
}

function FootButton({ label, pressed, onClick, children }: {
  label: string
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="grid size-10 place-items-center rounded-xl text-(--nx-mut) hover:bg-(--nx-soft) hover:text-foreground [&_svg]:size-[19px] [&_svg]:stroke-[1.8]"
    >
      {children}
    </button>
  )
}
