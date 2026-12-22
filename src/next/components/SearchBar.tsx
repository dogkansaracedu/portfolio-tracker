import { useEffect, useRef, type ReactNode } from "react"
import { Search, X } from "lucide-react"
import { IconButton, TopBar } from "@/next/components/TopBar"

interface SearchBarProps {
  title: string
  open: boolean
  onOpenChange: (open: boolean) => void
  query: string
  onQueryChange: (query: string) => void
  /** Filters still narrow the list while the field is closed: marks the button. */
  filtered?: boolean
  currency?: boolean
  /** Buttons after the search button. */
  children?: ReactNode
}

/** A top bar whose search button turns the bar into the search field. Closing
 *  the field clears it, so a list is never narrowed by hidden text. */
export function SearchBar({
  title,
  open,
  onOpenChange,
  query,
  onQueryChange,
  filtered = false,
  currency,
  children,
}: SearchBarProps) {
  const openerRef = useRef<HTMLSpanElement>(null)
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open) openerRef.current?.querySelector("button")?.focus()
    wasOpen.current = open
  }, [open])

  if (!open) {
    return (
      <TopBar title={title} currency={currency}>
        <span ref={openerRef} className="relative shrink-0">
          <IconButton
            label={filtered ? "Search, filtered" : "Search"}
            onClick={() => onOpenChange(true)}
          >
            <Search />
          </IconButton>
          {filtered && (
            <span className="pointer-events-none absolute top-2 right-2 size-2 rounded-full bg-(--nx-stock) ring-2 ring-background" />
          )}
        </span>
        {children}
      </TopBar>
    )
  }

  const close = () => {
    onQueryChange("")
    onOpenChange(false)
  }
  return (
    <header className="sticky top-0 z-10 flex h-15 items-center gap-1 bg-background pr-2 pl-5">
      <h1 className="sr-only">{title}</h1>
      <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-[14px] bg-(--nx-soft) px-3.5 text-(--nx-mut) focus-within:outline-2 focus-within:outline-(--nx-stock)">
        <Search className="size-5 shrink-0 stroke-[1.8]" />
        <input
          type="search"
          aria-label="Search"
          autoFocus
          autoComplete="off"
          enterKeyHint="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") close()
            if (e.key === "Enter") e.currentTarget.blur()
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <IconButton label="Close search" onClick={close}>
        <X />
      </IconButton>
    </header>
  )
}
