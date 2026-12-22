import { useEffect, useRef, type ReactNode, type Ref } from "react"
import { Search, X } from "lucide-react"
import { IconButton, TopBar } from "@/next/components/TopBar"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { cn } from "@/lib/utils"

interface SearchBarProps {
  title: string
  /** The text; null while the field is closed. */
  search: string | null
  onSearch: (search: string | null) => void
  /** Filters still narrow the list while the field is closed: marks the button. */
  filtered?: boolean
  currency?: boolean
  /** Controls after the search. */
  children?: ReactNode
}

/** A top bar with a search. On a phone the button turns the bar into the field
 *  and closing it clears it, so a list is never narrowed by hidden text; a
 *  laptop always shows the field. */
export function SearchBar(props: SearchBarProps) {
  return useIsDesktop() ? <DesktopBar {...props} /> : <PhoneBar {...props} />
}

function DesktopBar({ title, search, onSearch, currency, children }: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return
      e.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <TopBar title={title} currency={currency}>
      <SearchField
        inputRef={inputRef}
        shortcut="/"
        value={search ?? ""}
        onChange={(text) => onSearch(text || null)}
        onEscape={() => {
          onSearch(null)
          inputRef.current?.blur()
        }}
        className="w-72 rounded-xl"
      >
        {search ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              onSearch(null)
              inputRef.current?.focus()
            }}
            className="-mr-2 grid size-8 place-items-center rounded-lg hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        ) : (
          <kbd aria-hidden className="font-sans text-sm">/</kbd>
        )}
      </SearchField>
      {children}
    </TopBar>
  )
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input, textarea, select"))

function PhoneBar({ title, search, onSearch, filtered = false, currency, children }: SearchBarProps) {
  const open = search !== null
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
            onClick={() => onSearch("")}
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

  return (
    <header className="sticky top-0 z-10 flex h-15 items-center gap-1 bg-background pr-2 pl-5">
      <h1 className="sr-only">{title}</h1>
      <SearchField
        // Empty = just opened. One restored by Back must not raise the keyboard.
        autoFocus={search === ""}
        value={search}
        onChange={onSearch}
        onEscape={() => onSearch(null)}
        className="flex-1 rounded-[14px]"
      />
      <IconButton label="Close search" onClick={() => onSearch(null)}>
        <X />
      </IconButton>
    </header>
  )
}

function SearchField({ inputRef, autoFocus, shortcut, value, onChange, onEscape, className, children }: {
  inputRef?: Ref<HTMLInputElement>
  autoFocus?: boolean
  shortcut?: string
  value: string
  onChange: (value: string) => void
  onEscape: () => void
  className: string
  /** After the text. */
  children?: ReactNode
}) {
  return (
    <label
      className={cn(
        "flex h-11 min-w-0 items-center gap-2.5 bg-(--nx-soft) px-3.5 text-(--nx-mut) focus-within:outline-2 focus-within:outline-(--nx-stock)",
        className,
      )}
    >
      <Search className="size-5 shrink-0 stroke-[1.8]" />
      <input
        ref={inputRef}
        type="search"
        aria-label="Search"
        aria-keyshortcuts={shortcut}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onEscape()
          if (e.key === "Enter") e.currentTarget.blur()
        }}
        className="h-full min-w-0 flex-1 bg-transparent text-base text-foreground outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {children}
    </label>
  )
}
