import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/** The underlined choices over a list or chart: what it is grouped by. */
export function Tabs<Id extends string>({ label, tabs, value, onChange, className }: {
  label: string
  tabs: readonly { id: Id; label: string; badge?: ReactNode }[]
  value: Id
  onChange: (id: Id) => void
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex gap-4 border-b border-(--nx-line) px-5 lg:mx-5 lg:gap-5 lg:px-0",
        className,
      )}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            "relative -mb-px h-11 min-w-11 border-b-2 font-[550]",
            value === tab.id ? "border-foreground" : "border-transparent text-(--nx-mut) hover:text-foreground",
          )}
        >
          {tab.label}
          {tab.badge}
        </button>
      ))}
    </div>
  )
}
