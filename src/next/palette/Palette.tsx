import { useId, useMemo, useRef, useState, type ReactNode } from "react"
import { useLocation, useNavigate } from "react-router"
import {
  Banknote, Eye, EyeOff, LayoutDashboard, Moon, Plus, RefreshCw, Search, Sun, UserRound,
} from "lucide-react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { AssetIcon } from "@/components/common/AssetIcon"
import { Dialog, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog"
import { useDisplayCurrency } from "@/contexts/DisplayContext"
import { useTheme } from "@/contexts/ThemeContext"
import { useAssets } from "@/hooks/useAssets"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { usePortfolio, type EnrichedAsset } from "@/hooks/usePortfolio"
import { usePrices } from "@/hooks/usePrices"
import { formatTimeAgo } from "@/lib/age"
import { CURRENCY_SYMBOLS } from "@/lib/constants/currencies"
import { HANE_LABEL, HANE_VIEW } from "@/lib/constants/owners"
import { followsOwnerView, OWNER_VIEW_SELECTOR_LABEL } from "@/lib/constants/ownerViewRoutes"
import { TRANSACTION_TYPE_DISPLAY } from "@/lib/constants/transaction-types"
import { LOOK_COPY, setLook } from "@/lib/look"
import { rowFigures } from "@/lib/portfolio/row-figures"
import { cn } from "@/lib/utils"
import type { AddRequest } from "@/next/add/AddSheetContext"
import type { Side } from "@/next/add/trades"
import { NO_RESULTS } from "@/next/components/ListMessage"
import { MAIN, REST } from "@/next/desktop/navItems"
import { formatReturn, isFlat, MISSING, toneClass } from "@/next/lib/format"
import { tickerLabel } from "@/next/lib/tickerLabel"
import { useActiveRow } from "@/next/lib/useActiveRow"
import { useNextMoney } from "@/next/lib/useNextMoney"
import { useSources } from "@/next/lib/useSources"
import { find, type Findable } from "@/next/palette/rank"
import { recentAssetIds } from "@/next/palette/recent"
import { ADD_KEY } from "@/next/palette/useShortcuts"

interface Props {
  open: boolean
  /** Gets the focus back on close. */
  opener: Element | null
  onClose: () => void
  onAdd: (request?: AddRequest) => void
}

interface Item extends Findable {
  id: string
  /** Shown instead of the title, which is what the search reads. */
  label?: string
  icon: ReactNode
  detail?: string
  /** On the right: what a held asset is worth and did today, or its keys. */
  right?: ReactNode
  run: () => void
}

/** Assets listed before anything is typed. */
const FIRST_ASSETS = 5

export default function Palette({ open, opener, onClose, onAdd }: Props) {
  // The Add sheet opens as this closes, and takes the focus.
  const handedOver = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogPortal className="nx">
        <DialogOverlay className="bg-(--nx-shade) duration-200 supports-backdrop-filter:backdrop-blur-none motion-reduce:animate-none" />
        <DialogPrimitive.Popup
          initialFocus={inputRef}
          finalFocus={() => {
            if (handedOver.current) {
              handedOver.current = false
              return false
            }
            return opener instanceof HTMLElement && opener.isConnected && opener !== document.body
              ? opener
              : true
          }}
          className="fixed inset-x-0 top-[16dvh] z-50 mx-auto flex max-h-[min(34rem,76dvh)] w-full max-w-[36rem] flex-col overflow-hidden rounded-3xl bg-background ring-1 ring-(--nx-line) text-foreground outline-none transition-[translate,opacity] duration-150 ease-[cubic-bezier(.2,.85,.2,1)] data-ending-style:opacity-0 data-starting-style:-translate-y-2 data-starting-style:opacity-0 motion-reduce:transition-none"
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <Finder
            inputRef={inputRef}
            onClose={onClose}
            onAdd={(request) => {
              handedOver.current = true
              onClose()
              onAdd(request)
            }}
          />
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  )
}

function Finder({ inputRef, onClose, onAdd }: {
  inputRef: React.RefObject<HTMLInputElement | null>
  onClose: () => void
  onAdd: (request?: AddRequest) => void
}) {
  const listId = useId()
  const [query, setQuery] = useState("")
  const { assets, first, pages, actions, tradesOf } = useItems(onClose, onAdd)

  const typed = query.trim() !== ""
  const items = typed ? find(query, [...assets, ...pages, ...actions], tradesOf) : [...first, ...pages]
  const { active, setActive, listRef, onKeyDown } = useActiveRow(items.length, (i) => items[i].run())

  return (
    <>
      <label className="flex h-15 shrink-0 items-center gap-3 px-5 text-(--nx-mut)">
        <Search aria-hidden className="size-5 shrink-0 stroke-[1.8]" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search"
          aria-expanded
          aria-autocomplete="list"
          aria-controls={listId}
          aria-activedescendant={items.length > 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
            listRef.current?.scrollTo({ top: 0 })
          }}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-foreground outline-none placeholder:text-(--nx-mut)"
        />
      </label>
      <div className="h-px shrink-0 bg-(--nx-line)" />
      {items.length === 0 && (
        <p role="status" className="py-10 text-center text-(--nx-mut)">{NO_RESULTS}</p>
      )}
      <div
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label="Results"
        // The focus stays in the field.
        onMouseDown={(e) => e.preventDefault()}
        className={cn("min-h-0 overflow-y-auto overscroll-contain p-2", items.length === 0 && "hidden")}
      >
        {items.map((item, i) => (
          <div key={item.id}>
            {!typed && i > 0 && i === first.length && (
              <div aria-hidden className="mx-3 my-2 h-px bg-(--nx-line)" />
            )}
            <div
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setActive(i)}
              onClick={item.run}
              className={cn(
                "flex h-11 cursor-default items-center gap-3 rounded-xl px-3 [&>svg]:mx-0.5 [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:stroke-[1.8] [&>svg]:text-(--nx-mut)",
                i === active && "bg-(--nx-soft)",
              )}
            >
              {item.icon}
              <span className="shrink-0 font-[550]">{item.label ?? item.title}</span>
              <span className="min-w-0 flex-1 truncate text-sm text-(--nx-mut)">{item.detail}</span>
              {item.right}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

function useItems(onClose: () => void, onAdd: (request?: AddRequest) => void) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { assets: catalog } = useAssets()
  // The platform view is the one that keeps every asset a row of its own.
  const { enrichedAssets, dailyReturnAvailable } = usePortfolio({ groupBy: "platform", sortBy: "value" })
  const { loading, failed } = useSources()
  const { currency, toggleCurrency, obfuscated, toggleObfuscated } = useDisplayCurrency()
  const { money } = useNextMoney()
  const { theme, toggleTheme } = useTheme()
  const { lastUpdated, refreshPrices } = usePrices()
  const { hasOwnerViews, owners, view, setView } = useOwnerScope()
  const [recent] = useState(recentAssetIds)

  // Without every source a figure would be wrong: the names stay, unvalued.
  const held = useMemo(
    () => (loading || failed ? [] : enrichedAssets),
    [loading, failed, enrichedAssets],
  )
  const all = useMemo(() => {
    const heldIds = new Set(held.map((a) => a.id))
    return [...held, ...catalog.filter((a) => a.is_active && !heldIds.has(a.id))]
  }, [held, catalog])

  // Takes the place of the history entry the open palette stands on
  // (`useCloseOnBack`), so Back from the new page returns to this one.
  const open = (to: string) => {
    if (to !== pathname) navigate(to, { replace: true })
    onClose()
  }
  const act = (action: () => void) => () => {
    action()
    onClose()
  }

  const figures = (asset: EnrichedAsset) => {
    const { showReturn, netUsd, netPct } = rowFigures(asset, "daily", dailyReturnAvailable, currency)
    const missing = !showReturn || netPct === null || isFlat(netUsd)
    const text = missing ? MISSING : formatReturn(netPct)
    const unsigned = /^[\d–]/.test(text)
    return (
      <span className="flex shrink-0 text-right text-[15px] font-[550] tabular-nums">
        {money(asset.currentValueUsd)}
        <span className={cn("w-17", toneClass(unsigned ? 0 : netUsd))}>
          {text}
        </span>
      </span>
    )
  }
  const nameOf = (asset: (typeof all)[number]) => ({
    title: tickerLabel(asset.ticker),
    words: `${asset.ticker} ${asset.name}`,
    detail: asset.name,
    icon: <AssetIcon asset={asset} size="lg" className="size-6 text-[9px]" />,
  })
  const assetItem = (asset: (typeof all)[number]): Item => ({
    ...nameOf(asset),
    id: asset.id,
    right: "currentValueUsd" in asset ? figures(asset) : undefined,
    run: () => open(`/assets/${asset.id}`),
  })
  const tradesOf = (side: Side): Item[] =>
    (side === "sell" ? held : all).map((asset) => {
      const name = nameOf(asset)
      return {
        ...name,
        id: `${side}-${asset.id}`,
        // The asset's own name is what is looked for, not the verb.
        label: `${TRANSACTION_TYPE_DISPLAY[side].label} ${name.title}`,
        run: () => onAdd({ assetId: asset.id, side }),
      }
    })

  const recentRows = recent.flatMap((id) => all.find((a) => a.id === id && pathname !== `/assets/${id}`) ?? [])
  const first = [...new Set([...recentRows, ...held])].slice(0, FIRST_ASSETS)

  const otherCurrency = currency === "USD" ? "TRY" : "USD"
  const add: Item = {
    id: "add",
    title: "Add",
    words: "buy sell transaction",
    icon: <Plus />,
    right: <Keys>{ADD_KEY}</Keys>,
    run: () => onAdd(),
  }
  const pages: Item[] = [
    add,
    ...[...MAIN, ...REST].map(({ to, label, icon: Icon, key }) => ({
      id: to,
      title: label,
      words: to === "/transactions" ? "transactions" : undefined,
      icon: <Icon />,
      right: key && <Keys>{`g ${key}`}</Keys>,
      run: () => open(to),
    })),
  ]
  const actions: Item[] = [
    {
      id: "currency",
      title: `Show ${CURRENCY_SYMBOLS[otherCurrency]}`,
      words: `currency ${otherCurrency} ${otherCurrency === "TRY" ? "lira" : "dollar"}`,
      icon: <Banknote />,
      run: act(toggleCurrency),
    },
    {
      id: "hide",
      title: obfuscated ? "Show amounts" : "Hide amounts",
      icon: obfuscated ? <Eye /> : <EyeOff />,
      run: act(toggleObfuscated),
    },
    {
      id: "theme",
      title: theme === "dark" ? "Light" : "Dark",
      words: "theme mode",
      icon: theme === "dark" ? <Sun /> : <Moon />,
      run: act(toggleTheme),
    },
    {
      id: "refresh",
      title: "Refresh prices",
      detail: lastUpdated ? formatTimeAgo(lastUpdated) : undefined,
      icon: <RefreshCw />,
      run: act(refreshPrices),
    },
    ...(hasOwnerViews && followsOwnerView(pathname) ? [{ id: HANE_VIEW, name: HANE_LABEL }, ...owners] : [])
      .filter(({ id }) => id !== view)
      .map(({ id, name }) => ({
        id: `owner-${id}`,
        title: name,
        words: OWNER_VIEW_SELECTOR_LABEL,
        detail: OWNER_VIEW_SELECTOR_LABEL,
        icon: <UserRound />,
        run: act(() => setView(id)),
      })),
    {
      id: "classic",
      title: LOOK_COPY.backToClassic,
      icon: <LayoutDashboard />,
      // The switch unmounts this layout: only once its history entry is off.
      run: () => {
        window.addEventListener("popstate", () => setLook("classic"), { once: true })
        onClose()
      },
    },
  ]

  return { assets: all.map(assetItem), first: first.map(assetItem), pages, actions, tradesOf }
}

function Keys({ children }: { children: string }) {
  return (
    <span className="shrink-0 text-sm tracking-widest text-(--nx-mut) uppercase">{children}</span>
  )
}
