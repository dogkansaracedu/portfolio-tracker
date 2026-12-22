import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Link, Outlet, useLocation } from "react-router"
import { ArrowLeftRight, ChartPie, House, Menu, Plus } from "lucide-react"
import { LazyAddTransactionModal } from "@/components/transactions/LazyAddTransactionModal"
import { useTransactionModal } from "@/contexts/TransactionContext"
import { useAssets } from "@/hooks/useAssets"
import { useCloseOnBack } from "@/hooks/useCloseOnBack"
import { useHoldings } from "@/hooks/useHoldings"
import { usePlatforms } from "@/hooks/usePlatforms"
import { useScrollRestore } from "@/hooks/useScrollRestore"
import { matchesPath } from "@/lib/constants/navigation"
import { AddSheetContext, type AddRequest } from "@/next/add/AddSheetContext"
import { LazyAddSheet } from "@/next/add/LazyAddSheet"
import { SideNav } from "@/next/desktop/SideNav"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { LazyPalette } from "@/next/palette/LazyPalette"
import { noteOpened } from "@/next/palette/recent"
import { useShortcuts } from "@/next/palette/useShortcuts"
import { cn } from "@/lib/utils"
import "@/next/next.css"

type TabId = "home" | "portfolio" | "activity" | "more"

/** Which tab a page belongs to; anything unlisted sits under More. */
function tabOf(pathname: string): TabId {
  if (pathname === "/" || matchesPath(pathname, "/performance")) return "home"
  if (matchesPath(pathname, "/portfolio") || matchesPath(pathname, "/assets")) return "portfolio"
  if (matchesPath(pathname, "/transactions")) return "activity"
  return "more"
}

export default function NextLayout() {
  const { assets } = useAssets()
  const { platforms } = usePlatforms()
  const { refetch: refetchHoldings } = useHoldings()
  const { modalState, openTransactionModal, closeTransactionModal } = useTransactionModal()
  const { pathname } = useLocation()
  const mainRef = useScrollRestore()
  const desktop = useIsDesktop()

  const [add, setAdd] = useState<{
    open: boolean
    openId: number
    request?: AddRequest
    opener: Element | null
  }>({ open: false, openId: 0, opener: null })
  const openAdd = useCallback(
    (request?: AddRequest, opener = document.activeElement) => {
      // Buying a currency needs its own price currency: the full form asks.
      const asset = assets.find((a) => a.id === request?.assetId)
      if (asset?.is_currency) {
        openTransactionModal({ assetId: asset.id, type: request?.side })
        return
      }
      setAdd((last) => ({ open: true, openId: last.openId + 1, request, opener }))
    },
    [assets, openTransactionModal],
  )
  const closeAdd = useCallback(() => setAdd((last) => ({ ...last, open: false })), [])

  const [palette, setPalette] = useState<{ open: boolean; opener: Element | null }>({
    open: false,
    opener: null,
  })
  // A phone has no palette: one left open must not come back with the width.
  if (!desktop && palette.open) setPalette({ open: false, opener: null })
  const openPalette = () => setPalette({ open: true, opener: document.activeElement })
  const closePalette = () => setPalette((last) => ({ ...last, open: false }))
  useShortcuts({ enabled: desktop, onAdd: openAdd, onPalette: openPalette })
  useEffect(() => noteOpened(pathname), [pathname])

  // One entry for all: the palette can hand over to the sheet, and the sheet
  // to the full form.
  const addSaving = useRef(false)
  useCloseOnBack(palette.open || add.open || modalState.isOpen, () => {
    if (addSaving.current) return false
    closePalette()
    closeAdd()
    closeTransactionModal()
    return true
  })

  // The asset screen ends in its own Sell | Buy bar.
  const showTabs = !desktop && !matchesPath(pathname, "/assets")

  return (
    <AddSheetContext.Provider value={openAdd}>
      <div className="nx flex h-dvh flex-col overflow-hidden bg-background lg:flex-row">
        {desktop && <SideNav onAdd={() => openAdd()} onSearch={openPalette} />}
        {/* On a phone the scroll must chain to the page: containing it turns off the
            browser's own pull-to-refresh. */}
        <main ref={mainRef} className="min-w-0 flex-1 overflow-y-auto lg:overscroll-contain">
          {/* With the 20 px text padding every screen has, 32 px on a laptop. No
              fixed height: a sticky top bar leaves with the box around it. */}
          <div className="contents lg:mx-auto lg:block lg:max-w-[1440px] lg:px-3">
            <Outlet />
          </div>
        </main>
        {showTabs && <TabBar active={tabOf(pathname)} onAdd={() => openAdd()} />}
      </div>
      {desktop && (
        <LazyPalette
          {...palette}
          onClose={closePalette}
          onAdd={(request) => openAdd(request, palette.opener)}
        />
      )}
      <LazyAddSheet {...add} savingRef={addSaving} onClose={closeAdd} />
      <LazyAddTransactionModal
        assets={assets}
        platforms={platforms}
        onSuccess={refetchHoldings}
        canDelete
      />
    </AddSheetContext.Provider>
  )
}

function TabBar({ active, onAdd }: { active: TabId; onAdd: () => void }) {
  return (
    <nav className="grid shrink-0 grid-cols-5 border-t border-(--nx-line) bg-background pb-safe">
      <Tab to="/" label="Home" icon={<House />} active={active === "home"} />
      <Tab to="/portfolio" label="Portfolio" icon={<ChartPie />} active={active === "portfolio"} />
      <button
        type="button"
        aria-label="Add"
        onClick={onAdd}
        className="m-auto grid size-[50px] place-items-center rounded-full bg-foreground text-background"
      >
        <Plus className="size-6" />
      </button>
      <Tab to="/transactions" label="Activity" icon={<ArrowLeftRight />} active={active === "activity"} />
      <Tab to="/more" label="More" icon={<Menu />} active={active === "more"} />
    </nav>
  )
}

function Tab({ to, label, icon, active }: {
  to: string
  label: string
  icon: ReactNode
  active: boolean
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "grid h-17 place-content-center justify-items-center gap-[3px] text-xs font-[550] [&_svg]:size-[22px]",
        active ? "[&_svg]:stroke-[2.3]" : "text-(--nx-mut) [&_svg]:stroke-[1.8]",
      )}
    >
      {icon}
      {label}
    </Link>
  )
}
