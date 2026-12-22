import type { ReactNode } from "react"
import { Link } from "react-router"
import { ChevronDown, ChevronRight } from "lucide-react"
import type { TransactionLogFilters } from "@/hooks/useTransactionLog"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { BULK_ADD_ROUTE } from "@/lib/constants/app"
import {
  FILTERABLE_TYPES,
  FILTER_TYPE_DISPLAY,
  type TransactionFilterType,
} from "@/lib/constants/transaction-types"
import { useIsDesktop } from "@/next/lib/useIsDesktop"
import { cn } from "@/lib/utils"

interface ActivityFiltersProps {
  filters: TransactionLogFilters
  onChange: (filters: TransactionLogFilters) => void
  filtered: boolean
}

export function ActivityFilters({ filters, onChange, filtered }: ActivityFiltersProps) {
  const { platforms, platformLabel } = useOwnerScope()
  const desktop = useIsDesktop()
  const types = filters.types ?? []

  const toggleType = (type: TransactionFilterType) => {
    const next = types.includes(type) ? types.filter((t) => t !== type) : [...types, type]
    onChange({ ...filters, types: next.length > 0 ? next : undefined })
  }

  const typeChips = FILTERABLE_TYPES.map((type) => (
    <Chip key={type} on={types.includes(type)} onClick={() => toggleType(type)}>
      {FILTER_TYPE_DISPLAY[type].label}
    </Chip>
  ))

  if (desktop) {
    return (
      <div className="flex flex-wrap items-center gap-1 px-5 pb-3 text-sm font-[550]">
        <div role="group" aria-label="Type" className="flex gap-1.5">{typeChips}</div>
        <PlaceSelect
          value={filters.platformId}
          onChange={(platformId) => onChange({ ...filters, platformId })}
        />
        {filtered && (
          <button
            type="button"
            onClick={() => onChange({})}
            className="h-9 rounded-[10px] px-3 hover:bg-(--nx-soft)"
          >
            Clear
          </button>
        )}
        <Link
          to={BULK_ADD_ROUTE}
          className="-mr-3 ml-auto flex h-9 items-center rounded-[10px] px-3 whitespace-nowrap text-(--nx-mut) hover:bg-(--nx-soft) hover:text-foreground"
        >
          Bulk add
        </Link>
      </div>
    )
  }

  return (
    <div className="border-b border-(--nx-line) pt-1">
      <Chips label="Type">{typeChips}</Chips>
      <Chips label="Place">
        {platforms.map((p) => {
          const on = filters.platformId === p.id
          return (
            <Chip key={p.id} on={on} onClick={() => onChange({ ...filters, platformId: on ? undefined : p.id })}>
              {platformLabel(p)}
            </Chip>
          )
        })}
      </Chips>
      <div className="flex min-h-12 items-center text-[15px] font-[550] text-(--nx-mut)">
        <Link
          to={BULK_ADD_ROUTE}
          className="flex h-12 flex-1 items-center gap-1 px-5 active:bg-(--nx-soft)"
        >
          Bulk add
          <ChevronRight className="size-4" />
        </Link>
        {filtered && (
          <button type="button" onClick={() => onChange({})} className="h-12 px-5 text-foreground">
            Clear
          </button>
        )}
      </div>
    </div>
  )
}

function PlaceSelect({ value, onChange }: {
  value: string | undefined
  onChange: (platformId: string | undefined) => void
}) {
  const { platforms, platformLabel } = useOwnerScope()
  return (
    <span
      className={cn(
        "relative ml-3 flex items-center rounded-[10px]",
        value
          ? "bg-foreground text-background"
          : "bg-(--nx-soft) text-(--nx-mut) hover:text-foreground",
      )}
    >
      <select
        aria-label="Place"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="field-sizing-content h-9 max-w-44 cursor-pointer appearance-none truncate rounded-[10px] bg-transparent pr-8 pl-3 [&>option]:bg-background [&>option]:text-foreground"
      >
        <option value="">Place</option>
        {platforms.map((p) => (
          <option key={p.id} value={p.id}>{platformLabel(p)}</option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 size-4" />
    </span>
  )
}

function Chips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none]"
    >
      {children}
    </div>
  )
}

function Chip({ on, onClick, children }: {
  on: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-11 shrink-0 rounded-xl px-[15px] text-[15px] font-[550] whitespace-nowrap lg:h-9 lg:rounded-[10px] lg:px-3 lg:text-sm",
        on
          ? "bg-foreground text-background"
          : "bg-(--nx-soft) lg:text-(--nx-mut) lg:hover:text-foreground",
      )}
    >
      {children}
    </button>
  )
}
