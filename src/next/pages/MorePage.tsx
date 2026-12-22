import { Link } from "react-router"
import { BookOpen, ChevronRight, LogOut, Moon, RefreshCw, Sun } from "lucide-react"
import type { ReactNode } from "react"
import { useTheme } from "@/contexts/ThemeContext"
import { useAuth } from "@/hooks/useAuth"
import { usePrices } from "@/hooks/usePrices"
import { formatTimeAgo } from "@/lib/age"
import { BUILD_LABEL } from "@/lib/constants/build-info"
import { secondaryNavItems } from "@/lib/constants/navigation"
import { TopBar } from "@/next/components/TopBar"
import { cn } from "@/lib/utils"

const ROW = "flex min-h-14 w-full items-center gap-3 px-5 text-left font-medium active:bg-(--nx-soft) [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-(--nx-mut)"

export default function MorePage() {
  const { theme, toggleTheme } = useTheme()
  const { signOut } = useAuth()
  const { lastUpdated, refreshing, refreshPrices } = usePrices()

  return (
    <>
      <TopBar title="More" currency={false} />
      <nav>
        {secondaryNavItems.map((item) => (
          <Link key={item.to} to={item.to} className={ROW}>
            <item.icon />
            <span className="flex-1">{item.label}</span>
            <ChevronRight />
          </Link>
        ))}
        <Link to="/glossary" className={ROW}>
          <BookOpen />
          <span className="flex-1">Glossary</span>
          <ChevronRight />
        </Link>
      </nav>
      <div className="mt-2 border-t border-(--nx-line) pt-2 pb-6">
        <Action
          icon={<RefreshCw className={cn(refreshing && "animate-spin motion-reduce:animate-none")} />}
          label="Refresh prices"
          detail={lastUpdated ? formatTimeAgo(lastUpdated) : undefined}
          onClick={refreshPrices}
        />
        <Action
          icon={theme === "dark" ? <Sun /> : <Moon />}
          label={theme === "dark" ? "Light" : "Dark"}
          onClick={toggleTheme}
        />
        <Action icon={<LogOut />} label="Sign out" onClick={signOut} />
        <p className="px-5 pt-4 text-[13px] text-(--nx-mut) select-all">{BUILD_LABEL}</p>
      </div>
    </>
  )
}

function Action({ icon, label, detail, onClick }: {
  icon: ReactNode
  label: string
  detail?: string
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className={ROW}>
      {icon}
      <span className="flex-1">{label}</span>
      {detail && <span className="text-sm text-(--nx-mut)">{detail}</span>}
    </button>
  )
}
