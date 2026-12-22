import { NEXT_RANGES, type NextRange } from "@/next/lib/ranges"
import { cn } from "@/lib/utils"

export function RangeTabs({
  value,
  onChange,
  ranges = NEXT_RANGES,
}: {
  value: NextRange
  onChange: (range: NextRange) => void
  ranges?: readonly { id: NextRange; label: string }[]
}) {
  return (
    <div role="group" aria-label="Range" className="flex px-3">
      {ranges.map((range) => (
        <button
          key={range.id}
          type="button"
          aria-pressed={value === range.id}
          onClick={() => onChange(range.id)}
          className={cn(
            "h-11 flex-1 rounded-[10px] text-sm font-[550]",
            value === range.id ? "bg-(--nx-soft)" : "text-(--nx-mut) hover:text-foreground",
          )}
        >
          {range.label}
        </button>
      ))}
    </div>
  )
}
