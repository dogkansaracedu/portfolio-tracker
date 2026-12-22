import type { ReactNode } from "react"
import { Link } from "react-router"
import { ChevronRight } from "lucide-react"
import type { TransactionLogFilters } from "@/hooks/useTransactionLog"
import { useOwnerScope } from "@/hooks/useOwnerScope"
import { BULK_ADD_ROUTE } from "@/lib/constants/app"
import {
  FILTERABLE_TYPES,
  FILTER_TYPE_DISPLAY,
  type TransactionFilterType,
} from "@/lib/constants/transaction-types"
import { cn } from "@/lib/utils"

interface ActivityFiltersProps {
  filters: TransactionLogFilters
  onChange: (filters: TransactionLogFilters) => void
  filtered: boolean
}

export function ActivityFilters({ filters, onChange, filtered }: ActivityFiltersProps) {
  const { platforms, platformLabel } = useOwnerScope()
  const types = filters.types ?? []

  const toggleType = (type: TransactionFilterType) => {
    const next = types.includes(type) ? types.filter((t) => t !== type) : [...types, type]
    onChange({ ...filters, types: next.length > 0 ? next : undefined })
  }

  return (
    <div className="border-b border-(--nx-line) pt-1">
      <Chips label="Type">
        {FILTERABLE_TYPES.map((type) => (
          <Chip key={type} on={types.includes(type)} onClick={() => toggleType(type)}>
            {FILTER_TYPE_DISPLAY[type].label}
          </Chip>
        ))}
      </Chips>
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
        "h-11 shrink-0 rounded-xl px-[15px] text-[15px] font-[550] whitespace-nowrap",
        on ? "bg-foreground text-background" : "bg-(--nx-soft)",
      )}
    >
      {children}
    </button>
  )
}
